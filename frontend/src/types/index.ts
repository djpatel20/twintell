export type Role = 'USER' | 'COMPANY' | 'ADMIN';

export type PostTopic =
  | 'BUSINESS_NEWS'
  | 'MANUFACTURING'
  | 'PRODUCTS'
  | 'WHOLESALE'
  | 'D2C_BRANDS'
  | 'FINANCE'
  | 'TECHNOLOGY'
  | 'AGRICULTURE'
  | 'JOBS'
  | 'MEMES';

export interface User {
  id: string;
  email: string;
  name: string;
  avatarUrl: string | null;
  role: Role | null;
  headline: string | null;
  bio: string | null;
  city: string | null;
  createdAt: string;
  updatedAt: string;
  company?: Company | null;
}

export interface Subcategory {
  id: string;
  categoryId: string;
  name: string;
  slug: string;
  isActive?: boolean;
  productsCount?: number;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  icon: string | null;
  isActive?: boolean;
  subcategories?: Subcategory[];
  stats?: {
    companiesCount: number;
    productsCount: number;
    postsCount: number;
    totalReferences: number;
  };
}

export interface TopSector {
  id: string;
  name: string;
  slug: string;
  icon: string | null;
  companyCount: number;
  productCount: number;
}

export interface Company {
  id: string;
  userId: string;
  name: string;
  slug: string;
  logoUrl: string | null;
  coverUrl: string | null;
  businessType: string;
  categoryId: string | null;
  subcategoryId?: string | null;
  customSubcategory?: string | null;
  city: string;
  state: string;
  description: string | null;
  tags: string[];
  yearFounded: number | null;
  gstin?: string | null;
  verified: boolean;
  followerCount: number;
  createdAt: string;
  updatedAt: string;
  category?: Category | null;
  subcategory?: Subcategory | null;
  isFollowing?: boolean;
}

export interface Product {
  id: string;
  companyId: string;
  categoryId: string | null;
  subcategoryId?: string | null;
  title: string;
  description: string | null;
  price: number | null;
  priceUnit: string | null;
  moq: number | null;
  images: string[];
  tags: string[];
  material: string | null;
  sizes: string | null;
  usage: string | null;
  createdAt: string;
  updatedAt: string;
  company?: Company;
  category?: Category | null;
  subcategory?: Subcategory | null;
}

export interface Post {
  id: string;
  companyId: string;
  categoryId?: string | null;
  category?: Category | null;
  content: string;
  images: string[];
  topic: PostTopic;
  likeCount: number;
  commentCount: number;
  createdAt: string;
  updatedAt: string;
  company: {
    id: string;
    name: string;
    slug: string;
    logoUrl: string | null;
    businessType: string;
    city: string;
    state: string;
    verified: boolean;
    gstin?: string | null;
    category?: {
      id: string;
      name: string;
      slug: string;
    } | null;
  };
  isLiked?: boolean;
}

export interface Comment {
  id: string;
  postId: string;
  userId: string;
  content: string;
  createdAt: string;
  user: {
    id: string;
    name: string;
    avatarUrl: string | null;
    headline: string | null;
    role: Role | null;
  };
}

export interface InquiryMessage {
  id: string;
  inquiryId: string;
  senderId: string;
  content: string;
  createdAt: string;
  status?: 'pending' | 'sent' | 'failed';
  sender?: {
    id: string;
    name: string;
    avatarUrl: string | null;
  };
}

export interface Inquiry {
  id: string;
  userId: string;
  companyId: string;
  productId: string | null;
  message: string;
  status?: string;
  createdAt: string;
  updatedAt?: string;
  user?: {
    id: string;
    name: string;
    email: string;
    avatarUrl: string | null;
    headline?: string | null;
    city?: string | null;
  };
  company?: {
    id: string;
    name: string;
    slug: string;
    logoUrl?: string | null;
    verified?: boolean;
    userId?: string;
  };
  product?: {
    id: string;
    title: string;
    images: string[];
    price: number | null;
    priceUnit: string | null;
    moq: number | null;
  } | null;
  messages?: InquiryMessage[];
}

export interface PaginatedResponse<T> {
  data: T[];
  nextCursor: string | null;
}

export interface ApiError {
  error: {
    code: string;
    message: string;
  };
}

export type NotificationType = 'LIKE' | 'FOLLOW';

export interface Notification {
  id: string;
  userId: string;
  actorId: string;
  type: NotificationType;
  postId: string | null;
  isRead: boolean;
  createdAt: string;
  actor: {
    id: string;
    name: string;
    avatarUrl: string | null;
    role: Role | null;
    company?: {
      id: string;
      name: string;
      slug: string;
      logoUrl: string | null;
      verified: boolean;
    } | null;
  };
  post?: {
    id: string;
    content: string;
    images: string[];
  } | null;
}

export interface Plan {
  id: string;
  code: 'FREE' | 'PRO' | 'ADVERTISING' | 'LEAD_GEN' | string;
  name: string;
  tagline?: string | null;
  priceYearly: number;
  priceMonthly: number;
  postsPerMonth: number | null;
  productsLimit: number | null;
  features: string[];
  badge?: string | null;
  isPopular: boolean;
  isActive: boolean;
}

export interface Subscription {
  id: string;
  companyId: string;
  planId: string;
  status: 'ACTIVE' | 'PAST_DUE' | 'CANCELLED' | 'EXPIRED';
  currentPeriodStart: string;
  currentPeriodEnd?: string | null;
  plan?: Plan;
}

export interface SubscriptionDetailsResponse {
  subscription: {
    id: string;
    status: string;
    currentPeriodStart: string;
    currentPeriodEnd: string | null;
  };
  plan: Plan;
  usage: {
    postsUsed: number;
    postsLimit: number | null;
    productsUsed: number;
    productsLimit: number | null;
    canPost: boolean;
    canListProduct: boolean;
    canReceiveInquiries: boolean;
  };
}

export interface AdminStats {
  totalCompanies: number;
  totalUsers: number;
  totalPosts: number;
  totalProducts: number;
  activePaidSubscriptions: number;
  activeAds: number;
  estimatedAnnualRevenue: number;
  planBreakdown: {
    FREE: number;
    PRO: number;
    ADVERTISING: number;
    LEAD_GEN: number;
  };
}

export interface AdminCompany {
  id: string;
  name: string;
  slug: string;
  logoUrl: string | null;
  city: string;
  state: string;
  businessType: string;
  verified: boolean;
  createdAt: string;
  owner: {
    id: string;
    name: string;
    email: string;
  };
  stats: {
    totalPosts: number;
    postsThisMonth: number;
    totalProducts: number;
    followers: number;
    inquiries: number;
  };
  subscription: {
    id: string;
    status: string;
    currentPeriodStart: string;
    currentPeriodEnd: string | null;
    plan: {
      id: string;
      code: string;
      name: string;
      priceYearly: number;
      postsPerMonth: number | null;
      productsLimit: number | null;
    };
  } | null;
}

export interface SponsoredAd {
  id: string;
  companyId?: string | null;
  title: string;
  description: string;
  imageUrl: string;
  ctaText: string;
  ctaUrl: string;
  category?: string | null;
  status: 'ACTIVE' | 'PAUSED' | 'EXPIRED';
  impressions: number;
  clicks: number;
  startDate: string;
  endDate?: string | null;
  createdAt: string;
  company?: {
    id: string;
    name: string;
    logoUrl: string | null;
    slug: string;
  } | null;
}

export interface AdminSubcategory {
  id?: string;
  categoryId?: string;
  name: string;
  slug?: string;
  isActive: boolean;
  isDeleted?: boolean;
  productsCount?: number;
}

export interface AdminCategory {
  id?: string;
  name: string;
  slug?: string;
  icon?: string | null;
  isActive: boolean;
  isDeleted?: boolean;
  stats?: {
    companiesCount: number;
    productsCount: number;
    postsCount: number;
    totalReferences: number;
  };
  subcategories: AdminSubcategory[];
}
