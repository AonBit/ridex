import { RentCtaType } from "@prisma/client";
import { z } from "zod";

// Mirrors SiteConfig, ThemeConfig and PageContent in prisma/schema.prisma.
// Unknown keys (id, timestamps, navItems, ...) are stripped rather than rejected,
// so the output of /api/export can be imported unchanged.

const MAX_TEXT_LENGTH = 100_000;

const text = z.string().max(MAX_TEXT_LENGTH);
const nullableText = text.nullable().optional();

const siteConfigSchema = z.object({
  companyName: text,
  companyTagline: text,
  contactPhone: text,
  contactEmail: text,
  whatsapp: nullableText,
  address: text,
  businessHours: text,
  logoPath: nullableText,
  faviconPath: nullableText,
  rentCtaType: z.nativeEnum(RentCtaType).optional(),
  rentCtaTarget: nullableText,
  footerCopyright: text,
  legalNotice: nullableText
});

const themeConfigSchema = z.object({
  primaryColor: text,
  secondaryColor: text,
  accentColor: text,
  backgroundColor: text,
  surfaceColor: text,
  textColor: text,
  successColor: text,
  warningColor: text,
  errorColor: text,
  borderRadius: text,
  shadowStyle: text,
  fontHeading: text,
  fontBody: text
});

const pageContentSchema = z.object({
  heroTitle: text,
  heroSubtitle: text,
  heroCtaText: text,
  heroCtaLink: text,
  sectionFeaturedTitle: text,
  sectionWhyUsTitle: text,
  sectionBlogTitle: text,
  sectionFaqTitle: text,
  showWhyUs: z.boolean().optional(),
  showTestimonials: z.boolean().optional(),
  showFaq: z.boolean().optional(),
  showBlog: z.boolean().optional(),
  seoTitle: text,
  seoDescription: text,
  ogImagePath: nullableText
});

export const importSchema = z.object({
  siteConfig: siteConfigSchema.nullable().optional(),
  themeConfig: themeConfigSchema.nullable().optional(),
  pageContent: pageContentSchema.nullable().optional()
});
