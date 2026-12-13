import { extend } from 'flarum/common/extend';
import app from 'flarum/common/app';
import Page from 'flarum/common/components/Page';
import DiscussionHero from 'flarum/forum/components/DiscussionHero';
import DiscussionListItem from 'flarum/forum/components/DiscussionListItem';
import DiscussionPage from 'flarum/forum/components/DiscussionPage';
import sortTags from 'ext:flarum/tags/common/utils/sortTags';
import isDark from 'flarum/common/utils/isDark';

// Disable CSS transitions for 2 frames so color vars snap instantly.
function suppressTransitions(): void {
  document.documentElement.classList.add('colored--instant');
  requestAnimationFrame(() => requestAnimationFrame(() => {
    document.documentElement.classList.remove('colored--instant');
  }));
}

// Track last applied color so we only suppress transitions on actual color changes,
// not on every Mithril redraw (which would kill search/other animations mid-flight).
let lastAppliedColor: string | null | undefined = undefined;

function applyColor(color: string | null | undefined): void {
  if (color === lastAppliedColor) return;
  lastAppliedColor = color;
  suppressTransitions();
  if (color) {
    const contrast = isDark(color) ? 'var(--text-on-dark)' : 'var(--text-on-light)';
    document.body.style.setProperty('--colored-color', color);
    document.body.style.setProperty('--colored-contrast', contrast);
    document.body.classList.add('colored--active');
  } else {
    document.body.style.removeProperty('--colored-color');
    document.body.style.removeProperty('--colored-contrast');
    document.body.classList.remove('colored--active');
  }
}

function clearColor(): void {
  applyColor(null);
}

function tagColor(discussion: any): string | null {
  const tags = sortTags((discussion?.tags?.() as any[]) || []);
  return tags.length ? (tags[0] as any).color() || null : null;
}

// The discussion being opened, if the list already put it in the store.
// The route param is the slug ("123-title") or the bare id, so match both,
// the same way core's DiscussionPage.prefetchPosts() does.
function discussionFromRoute(): any | null {
  const idParam = m.route.param('id');
  if (!idParam) return null;

  const id = String(idParam).split('-')[0];

  return app.store.all('discussions').find((d: any) => d.slug() === idParam || d.id() === idParam || d.id() === id) || null;
}

app.initializers.add('ramon-colored', () => {
  // NOTE: app.forum is NOT yet set during initialize() — it's set after in boot().
  // Use app.beforeMount() for one-time setup that needs app.forum.

  app.beforeMount(() => {
    const borderStyle = app.forum.attribute<string>('colored.borderStyle') || 'none';
    document.documentElement.setAttribute('data-colored-border', borderStyle);
  });

  // Inject --item-tag-color on each card for the border LESS rules.
  // Colors are NOT applied on click anymore: doing so recolored the page the
  // user was still looking at (buttons, header) before the discussion loaded.
  extend(DiscussionListItem.prototype, 'view', function (vdom) {
    const color = tagColor(this.attrs.discussion);
    if (!color || !vdom?.attrs) return;

    vdom.attrs.style = { ...(vdom.attrs.style || {}), '--item-tag-color': color };
  });

  // Every page decides its colors when it is created, in the same render that
  // replaces the previous page, so nothing changes color before navigation.
  // A discussion opened from the list is already in the store, so its tag
  // color is applied right away instead of waiting for the API response.
  extend(Page.prototype, 'oninit', function () {
    applyColor(this instanceof DiscussionPage ? tagColor(discussionFromRoute()) : null);
  });

  // Discussions that were not in the store get their color once the hero renders.
  extend(DiscussionHero.prototype, ['oninit', 'onupdate'], function () {
    applyColor(tagColor(this.attrs.discussion));
  });

  // Fallback for routes whose component does not extend Page. Mithril creates
  // the next page before removing this one, so skip when it is a discussion too.
  extend(DiscussionPage.prototype, 'onremove', function () {
    if (!app.current?.matches(DiscussionPage)) clearColor();
  });
});
