// A published news article as the public news API returns it (GET /news and GET /news/article/:slug).
export interface PublicArticle {
  slug: string;
  title: string;
  summary: string;
  content?: string;
  category: 'update' | 'event' | 'announcement';
  coverImage: string;
  publishedAt: string | null;
  author: string;
}
