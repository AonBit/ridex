import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { detectImageType } from "../lib/image-type";
import { importSchema } from "../lib/import-schema";

describe("detectImageType", () => {
  test("accepts JPEG and PNG signatures", () => {
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
    assert.deepEqual(detectImageType(jpeg), { mimeType: "image/jpeg", extension: "jpg" });
    assert.deepEqual(detectImageType(png), { mimeType: "image/png", extension: "png" });
  });

  test("rejects disguised, truncated and empty data", () => {
    assert.equal(detectImageType(Buffer.from("<!doctype html><script>alert(1)</script>")), null);
    assert.equal(detectImageType(Buffer.from([0x89, 0x50, 0x4e, 0x47])), null);
    assert.equal(detectImageType(Buffer.alloc(0)), null);
  });
});

const siteConfig = {
  companyName: "Example",
  companyTagline: "Tagline",
  contactPhone: "000",
  contactEmail: "info@example.com",
  whatsapp: null,
  address: "Address",
  businessHours: "9-18",
  logoPath: "/assets/images/logo.svg",
  faviconPath: null,
  rentCtaType: "phone",
  rentCtaTarget: null,
  footerCopyright: "Copyright",
  legalNotice: null
};

const themeConfig = Object.fromEntries(
  [
    "primaryColor", "secondaryColor", "accentColor", "backgroundColor", "surfaceColor", "textColor",
    "successColor", "warningColor", "errorColor", "borderRadius", "shadowStyle", "fontHeading", "fontBody"
  ].map((key) => [key, "value"])
);

const pageContent = {
  heroTitle: "Title",
  heroSubtitle: "Subtitle",
  heroCtaText: "Go",
  heroCtaLink: "#featured-car",
  sectionFeaturedTitle: "Featured",
  sectionWhyUsTitle: "Why",
  sectionBlogTitle: "",
  sectionFaqTitle: "FAQ",
  showWhyUs: true,
  showTestimonials: false,
  showFaq: true,
  showBlog: false,
  seoTitle: "SEO",
  seoDescription: "Description",
  ogImagePath: null
};

describe("importSchema", () => {
  test("accepts the export shape and strips ids, timestamps and extra sections", () => {
    const row = { id: 1, createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-02T00:00:00.000Z" };
    const exported = {
      exportedAt: "2026-01-03T00:00:00.000Z",
      siteConfig: { ...row, ...siteConfig },
      themeConfig: { ...row, ...themeConfig },
      pageContent: { ...row, ...pageContent },
      navItems: [{ id: "a", label: "Home" }],
      cars: [],
      blogPosts: [],
      faqItems: [],
      whyUsItems: []
    };
    assert.deepEqual(importSchema.parse(exported), { siteConfig, themeConfig, pageContent });
  });

  test("rejects an unknown enum value", () => {
    assert.equal(importSchema.safeParse({ siteConfig: { ...siteConfig, rentCtaType: "fax" } }).success, false);
  });

  test("rejects Prisma operation objects in place of values", () => {
    const payloads = [
      { siteConfig: { ...siteConfig, companyName: { set: "x" } } },
      { siteConfig: { ...siteConfig, logoPath: { set: null } } },
      { pageContent: { ...pageContent, showFaq: { set: true } } },
      { themeConfig: { ...themeConfig, primaryColor: { connect: { id: 1 } } } }
    ];
    for (const payload of payloads) {
      assert.equal(importSchema.safeParse(payload).success, false, JSON.stringify(payload));
    }
  });

  test("accepts null for all three sections", () => {
    const empty = { siteConfig: null, themeConfig: null, pageContent: null };
    assert.deepEqual(importSchema.parse(empty), empty);
  });
});
