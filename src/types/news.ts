export type Language = 'en' | 'hi';

export type ArticleStatus =
  | 'draft'
  | 'in_review'
  | 'approved'
  | 'scheduled'
  | 'published'
  | 'on_hold'
  | 'archived';

export interface ArticleRevision {
  id: string;
  titleEn: string;
  titleHi: string;
  summaryEn: string;
  summaryHi: string;
  bodyEn: string;
  bodyHi: string;
  editedBy: string;
  editedAt: string;
  note: string;
}

export interface AuthorSocialLinks {
  x?: string;
  linkedin?: string;
  email?: string;
  website?: string;
}

export interface AuthorProfile {
  id: string;
  slug: string;
  name: string;
  roleEn: string;
  roleHi: string;
  bioEn: string;
  bioHi: string;
  location: string;
  avatarUrl?: string;
  expertise: string[];
  email?: string;
  socials?: AuthorSocialLinks;
  articleCount?: number;
  totalViews?: number;
  latestPublishedAt?: string;
}

export interface Article {
  id: string;
  slug: string;
  titleEn: string;
  titleHi: string;
  summaryEn: string;
  summaryHi: string;
  bodyEn: string;
  bodyHi: string;
  categorySlug: string;
  subcategorySlug?: string;
  tags: string[];
  authorId: string;
  authorSlug?: string;
  authorName: string;
  authorRole: string;
  authorRoleHi?: string;
  authorBio?: string;
  authorBioHi?: string;
  authorAvatar?: string;
  authorLocation?: string;
  authorExpertise?: string[];
  authorEmail?: string;
  authorSocials?: AuthorSocialLinks;
  featuredImage: string;
  imageAlt: string;
  imageCaption: string;
  imageCredit: string;
  status: ArticleStatus;
  language: 'both' | 'hi' | 'en';
  isBreaking: boolean;
  isFeatured: boolean;
  isTrending: boolean;
  isEditorsPick: boolean;
  isSponsored: boolean;
  sponsorName?: string;
  sponsorLogoUrl?: string;
  sponsorUrl?: string;
  sponsorDisclaimerEn?: string;
  sponsorDisclaimerHi?: string;
  sponsorCampaignId?: string;
  commentsEnabled: boolean;
  homepagePriority: number;
  views: number;
  readTimeMinutes: number;
  seoTitle?: string;
  seoDescription?: string;
  focusKeyword?: string;
  canonicalUrl?: string;
  ogImage?: string;
  noindex?: boolean;
  publishedAt: string;
  scheduledAt?: string;
  createdAt: string;
  updatedAt: string;
  revisions?: ArticleRevision[];
}

export interface Category {
  id: string;
  slug: string;
  nameEn: string;
  nameHi: string;
  parentSlug?: string;
  descriptionEn: string;
  descriptionHi: string;
  seoTitle?: string;
  seoDescription?: string;
  isRegional: boolean;
  commentsEnabled: boolean;
  active?: boolean;
  order: number;
}

export interface BreakingNewsItem {
  id: string;
  headlineEn: string;
  headlineHi: string;
  articleSlug?: string;
  categorySlug?: string;
  priority: number;
  active: boolean;
  showPopup?: boolean;
  expiresAt: string;
  createdAt: string;
}

export interface LiveUpdate {
  id: string;
  eventId: string;
  headlineEn: string;
  headlineHi: string;
  bodyEn: string;
  bodyHi: string;
  isKeyUpdate: boolean;
  onHold?: boolean;
  mediaUrl?: string;
  authorName: string;
  createdAt: string;
}

export interface LiveEvent {
  id: string;
  slug: string;
  titleEn: string;
  titleHi: string;
  summaryEn: string;
  summaryHi: string;
  status: 'live' | 'on_hold' | 'completed';
  categorySlug: string;
  featuredImage: string;
  startedAt: string;
  updatedAt: string;
  updates: LiveUpdate[];
}

export interface VideoItem {
  id: string;
  slug: string;
  titleEn: string;
  titleHi: string;
  descriptionEn: string;
  descriptionHi: string;
  categorySlug: string;
  playlist: string;
  thumbnailUrl: string;
  videoUrl?: string;
  youtubeId?: string;
  durationSeconds: number;
  isShort: boolean;
  active?: boolean;
  views: number;
  captionsEn?: string;
  captionsHi?: string;
  publishedAt: string;
}

export interface GallerySlide {
  id: string;
  imageUrl: string;
  headlineEn: string;
  headlineHi: string;
  captionEn: string;
  captionHi: string;
  photographer: string;
  downloadAllowed: boolean;
}

export interface GalleryItem {
  id: string;
  slug: string;
  titleEn: string;
  titleHi: string;
  descriptionEn: string;
  descriptionHi: string;
  categorySlug: string;
  coverImage: string;
  isVisualStory: boolean;
  slides: GallerySlide[];
  publishedAt: string;
}

export interface CommentReply {
  id: string;
  userId: string;
  userName: string;
  content: string;
  createdAt: string;
}

export interface CommentItem {
  id: string;
  articleId: string;
  articleSlug: string;
  userId: string;
  userName: string;
  content: string;
  status: 'approved' | 'pending' | 'on_hold' | 'rejected' | 'reported';
  likes: number;
  dislikes: number;
  reportCount: number;
  replies: CommentReply[];
  createdAt: string;
}

export * from './ads';

export interface HomepageSectionConfig {
  id: string;
  key:
    | 'lead_grid'
    | 'trending_strip'
    | 'regional_desks'
    | 'video_desk'
    | 'photo_stories'
    | 'category_spotlight'
    | 'opinion_specials';
  titleEn: string;
  titleHi: string;
  enabled: boolean;
  limit: number;
  order: number;
  categorySlug?: string;
}

export interface MenuSubItemConfig {
  id: string;
  labelEn: string;
  labelHi: string;
  to: string;
  enabled: boolean;
  openInNewTab?: boolean;
}

export interface MenuItemConfig {
  id: string;
  labelEn: string;
  labelHi: string;
  to: string;
  enabled: boolean;
  order: number;
  highlightGold?: boolean;
  isBrand?: boolean;
  openInNewTab?: boolean;
  children?: MenuSubItemConfig[];
}

export interface NavigationMenusConfig {
  headerMenu: MenuItemConfig[];
  topNetworkMenu: MenuItemConfig[];
  trendingTopicsMenu: MenuItemConfig[];
}

export interface PageContentSection {
  id: string;
  headingEn: string;
  headingHi: string;
  bodyEn: string;
  bodyHi: string;
}

export interface EditablePageConfig {
  slug: string;
  titleEn: string;
  titleHi: string;
  subtitleEn?: string;
  subtitleHi?: string;
  seoDescription?: string;
  enabled: boolean;
  isSystem?: boolean;
  showContactBox?: boolean;
  showContactForm?: boolean;
  contactFormHeadingEn?: string;
  contactFormHeadingHi?: string;
  contactSuccessMessageEn?: string;
  contactSuccessMessageHi?: string;
  sections: PageContentSection[];
  updatedAt?: string;
}

export interface FooterLinkItem {
  id: string;
  labelEn: string;
  labelHi: string;
  to: string;
  enabled: boolean;
  order: number;
  highlight?: boolean;
  openInNewTab?: boolean;
}

export interface FooterConfig {
  aboutTextEn: string;
  aboutTextHi: string;
  showRegionalDesks: boolean;
  regionalHeadingEn: string;
  regionalHeadingHi: string;
  sectionsHeadingEn: string;
  sectionsHeadingHi: string;
  sectionLinks: FooterLinkItem[];
  policiesHeadingEn: string;
  policiesHeadingHi: string;
  policyLinks: FooterLinkItem[];
  copyrightTextEn: string;
  copyrightTextHi: string;
  showUtilityLinks: boolean;
  showSocialLinks: boolean;
}

export interface UserAccountPageConfig {
  kickerEn: string;
  kickerHi: string;
  titleEn: string;
  titleHi: string;
  guestSubtitleEn: string;
  guestSubtitleHi: string;
  preferencesHeadingEn: string;
  preferencesHeadingHi: string;
  notificationsLabelEn: string;
  notificationsLabelHi: string;
  feedHeadingEn: string;
  feedHeadingHi: string;
  bookmarksHeadingEn: string;
  bookmarksHeadingHi: string;
  historyHeadingEn: string;
  historyHeadingHi: string;
  supportBoxEnabled: boolean;
  supportTitleEn: string;
  supportTitleHi: string;
  supportBodyEn: string;
  supportBodyHi: string;
  supportEmail: string;
}

export interface SiteSettings {
  brandNameEn: string;
  brandNameHi: string;
  taglineEn: string;
  taglineHi: string;
  accentColor: string;
  contactEmail: string;
  editorialPhone: string;
  officeAddress: string;
  socialLinks: {
    x: string;
    facebook: string;
    youtube: string;
    whatsapp: string;
  };
  liveTvTitleEn: string;
  liveTvTitleHi: string;
  liveTvStreamUrl: string;
  liveTvActive: boolean;
  liveTvChannelName: string;
  homepageSections: HomepageSectionConfig[];
  navigationMenus?: NavigationMenusConfig;
  sitePages?: EditablePageConfig[];
  footerConfig?: FooterConfig;
  userAccountPage?: UserAccountPageConfig;
  updatedAt: string;
}

export interface RedirectRule {
  id: string;
  fromPath: string;
  toPath: string;
  statusCode: 301 | 302;
  active?: boolean;
  createdAt: string;
}

export interface MediaAsset {
  id: string;
  title: string;
  url: string;
  folder: string;
  mimeType: string;
  altEn: string;
  altHi: string;
  captionEn: string;
  captionHi: string;
  credit: string;
  width: number;
  height: number;
  active?: boolean;
  createdAt: string;
}

export interface ActivityLog {
  id: string;
  actorEmail: string;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  createdAt: string;
}

export interface BookmarkRecord {
  articleId: string;
  slug: string;
  categorySlug: string;
  titleEn: string;
  titleHi: string;
  featuredImage: string;
  savedAt: string;
}

export interface ReadingHistoryRecord {
  articleId: string;
  slug: string;
  categorySlug: string;
  titleEn: string;
  titleHi: string;
  readAt: string;
}

export interface UserPreferences {
  preferredLanguage: Language;
  preferredCategories: string[];
  notificationsEnabled: boolean;
}

export interface EditorialRole {
  id: string;
  name: 'Admin' | 'Editor' | 'Reporter' | 'Reader';
  permissions: string[];
  membersCount: number;
}

export type AccessLevel =
  | 'super_admin'
  | 'managing_editor'
  | 'desk_editor'
  | 'reporter'
  | 'moderator'
  | 'ad_manager'
  | 'custom';

export type PermissionKey =
  | 'articles.create'
  | 'articles.edit_all'
  | 'articles.publish'
  | 'articles.delete'
  | 'breaking.manage'
  | 'live_blog.manage'
  | 'videos.manage'
  | 'categories.manage'
  | 'homepage.manage'
  | 'media.manage'
  | 'comments.moderate'
  | 'ads.manage'
  | 'ads.view'
  | 'ads.create'
  | 'ads.edit'
  | 'ads.delete'
  | 'ads.approve'
  | 'ads.publish'
  | 'ads.analytics'
  | 'ads.billing'
  | 'ads.settings'
  | 'seo.manage'
  | 'analytics.view'
  | 'settings.manage'
  | 'users.manage';

export interface CmsUserAccess {
  id: string;
  name: string;
  email: string;
  deskTitle: string;
  accessLevel: AccessLevel;
  grantedPermissions: PermissionKey[];
  revokedPermissions: PermissionKey[];
  allowedCategories: string[];
  status: 'active' | 'suspended';
  hasPasscode?: boolean;
  lastLoginAt?: string;
  createdAt: string;
  updatedAt: string;
}

