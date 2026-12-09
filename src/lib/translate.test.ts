import { describe, expect, it } from "vitest";
import {
  isFullyTranslated,
  localizeCategory,
  localizeFaq,
  localizeProduct,
  missingTranslations,
  recordMissingTranslations,
} from "./translate.ts";
import type { Category, Product, ProductLocale } from "./schema.ts";

/**
 * Minimal structural fixture. `missingTranslations` only reads the fields that
 * can carry untranslated text — tagline, design, features, colours, faq — so it
 * takes a narrow view of a product rather than the whole record, which also
 * keeps this fixture readable. Notably absent: sizes, price, style number.
 * Facts have one source and no locale variant.
 */
const product = (over: Record<string, unknown> = {}) => ({
  name: "HY2566 High-Neck One Piece",
  tagline: "A high-neck one piece cut for laps, not for lounging",
  design:
    "The neckline rises to the collarbone and stays put through a flip turn, " +
    "while the wide shoulder straps keep the strap line covered when the wearer " +
    "reaches overhead.",
  features: ["High neckline", "Chlorine resistant fabric"],
  colors: ["Black", "Navy", "Fuchsia"],
  faq: [{ question: "Does it run small?" }, { question: "How should it be washed?" }],
  locales: {},
  ...over,
});

/** A complete zh block for the fixture above. */
const completeZh: ProductLocale = {
  name: "HY2566 高领连体泳衣",
  tagline: "为游泳训练设计的高领连体泳衣，而不是泳池边的摆设",
  design:
    "领口一直延伸到锁骨，在转身蹬壁时也不会移位；" +
    "加宽的肩带在手臂举过头顶时仍然遮住肩带边缘，" +
    "背部为工字剪裁，让肩胛骨在活动时有足够的余量。",
  features: ["高领口", "抗氯面料"],
  colors: { Black: "黑色", Navy: "藏蓝", Fuchsia: "玫红" },
  faq: [
    { question: "尺码偏小吗？", answer: "按正常尺码选购即可，面料有四面弹力，包裹贴身但不压迫。" },
    { question: "应该怎么洗涤？", answer: "每次使用后用清水手洗，阴干，不要拧绞，也不要放入烘干机。" },
  ],
};

describe("missingTranslations", () => {
  it("reports nothing for the default locale", () => {
    expect(missingTranslations(product({ locales: { zh: completeZh } }) as never, "en")).toEqual([]);
  });

  it("reports the whole record when there is no zh block at all", () => {
    expect(missingTranslations(product() as never, "zh")).toEqual([
      "no zh locale block on this record",
    ]);
  });

  it("reports nothing when every translatable string is covered", () => {
    expect(missingTranslations(product({ locales: { zh: completeZh } }) as never, "zh")).toEqual([]);
    expect(isFullyTranslated(product({ locales: { zh: completeZh } }) as never, "zh")).toBe(true);
  });

  it("names a blank tagline even when the block exists", () => {
    const zh = { ...completeZh, tagline: "   " };
    expect(missingTranslations(product({ locales: { zh } }) as never, "zh")).toContain("tagline");
  });

  it("names the design prose only when the English record carries one", () => {
    const withoutDesign = product({ design: undefined, locales: { zh: { ...completeZh, design: "" } } });
    expect(missingTranslations(withoutDesign as never, "zh")).toEqual([]);

    const withDesign = product({ locales: { zh: { ...completeZh, design: "" } } });
    expect(missingTranslations(withDesign as never, "zh")).toContain("design");
  });

  it("reports a feature count mismatch rather than silently misaligning rows", () => {
    const zh = { ...completeZh, features: ["高领口"] };
    const missing = missingTranslations(product({ locales: { zh } }) as never, "zh");
    expect(missing).toContain("features: 1 translated, 2 in English");
  });

  it("names a colourway whose Chinese key is absent", () => {
    const zh = { ...completeZh, colors: { Black: "黑色", Navy: "藏蓝" } };
    expect(missingTranslations(product({ locales: { zh } }) as never, "zh")).toContain(
      "color: Fuchsia",
    );
  });

  it("treats a whitespace-only colour translation as missing", () => {
    const zh = { ...completeZh, colors: { ...completeZh.colors, Fuchsia: "  " } };
    expect(missingTranslations(product({ locales: { zh } }) as never, "zh")).toContain(
      "color: Fuchsia",
    );
  });

  it("reports a FAQ count mismatch rather than misaligning answers", () => {
    const zh = { ...completeZh, faq: [completeZh.faq[0]!] };
    expect(missingTranslations(product({ locales: { zh } }) as never, "zh")).toContain(
      "faq: 1 translated, 2 in English",
    );
  });
});

describe("recordMissingTranslations", () => {
  it("delegates product records to the field checklist", () => {
    expect(
      recordMissingTranslations({ kind: "product", value: product({ locales: { zh: completeZh } }) as never }, "zh"),
    ).toEqual([]);
    expect(
      recordMissingTranslations({ kind: "product", value: product() as never }, "zh"),
    ).toContain("no zh locale block on this record");
  });

  it("is quiet for the default locale whatever the record", () => {
    expect(recordMissingTranslations({ kind: "product", value: product() as never }, "en")).toEqual([]);
    expect(
      recordMissingTranslations({ kind: "other", value: { locales: {} } }, "en"),
    ).toEqual([]);
  });

  // The category schema requires every prose field once a zh block exists, so
  // presence is the whole check for non-product records.
  it("checks only presence for other record kinds", () => {
    expect(recordMissingTranslations({ kind: "other", value: { locales: {} } }, "zh")).toEqual([
      "no zh locale block on this record",
    ]);
    expect(
      recordMissingTranslations({ kind: "other", value: { locales: { zh: { name: "连体泳衣" } } } }, "zh"),
    ).toEqual([]);
  });
});

describe("localizeFaq", () => {
  it("swaps question and answer by position when counts match", () => {
    const english = [
      { question: "Does it run small?", answer: "Order your usual size." },
      { question: "How should it be washed?", answer: "Rinse by hand after each use." },
    ];
    expect(localizeFaq(completeZh, english)).toEqual([
      { question: completeZh.faq[0]!.question, answer: completeZh.faq[0]!.answer },
      { question: completeZh.faq[1]!.question, answer: completeZh.faq[1]!.answer },
    ]);
  });

  it("falls back to the English list when counts disagree", () => {
    const english = [{ question: "Does it run small?", answer: "Order your usual size." }];
    expect(localizeFaq(completeZh, english)).toBe(english);
    expect(localizeFaq(undefined, english)).toBe(english);
  });
});

/** A full Product record: localizeProduct takes the parsed shape. */
const fullProduct = (zh?: ProductLocale): Product =>
  ({
    slug: "hy2566-high-neck-one-piece",
    styleNo: "HY2566",
    category: "one-pieces",
    ...product({ locales: zh ? { zh } : {} }),
    photos: [{ src: "/products/hy2566/front.jpeg", alt: "Front view on a hanger", colorway: "Black" }],
    sizes: ["S", "M", "L"],
    price: { amount: 23, currency: "CNY", unit: "per piece", basis: "wholesale" },
    moqNote: "No minimum order — single pieces ship.",
    sources: [{ title: "华阳外贸更新文件夹.xlsx row 3", url: "odata/华阳外贸更新文件夹.xlsx", accessedAt: "2026-12-08" }],
    provenance: { draftedBy: "claude", draftedAt: "2026-12-08" },
    review: { reviewStatus: "draft" },
  }) as unknown as Product;

describe("localizeProduct", () => {
  it("returns the record untouched for the default locale", () => {
    const p = fullProduct(completeZh);
    expect(localizeProduct(p, "en")).toBe(p);
  });

  it("swaps prose and leaves every fact alone", () => {
    const localized = localizeProduct(fullProduct(completeZh), "zh");
    expect(localized.tagline).toBe(completeZh.tagline);
    expect(localized.design).toBe(completeZh.design);
    expect(localized.features).toEqual(completeZh.features);
    expect(localized.colors).toEqual(["黑色", "藏蓝", "玫红"]);
    expect(localized.faq[0]!.question).toBe(completeZh.faq[0]!.question);

    // The garment phrase is prose, so it swaps; everything below is a fact or
    // a proper noun and has no locale variant at all.
    expect(localized.name).toBe(completeZh.name);
    expect(localized.slug).toBe("hy2566-high-neck-one-piece");
    expect(localized.styleNo).toBe("HY2566");
    expect(localized.sizes).toEqual(["S", "M", "L"]);
    expect(localized.price).toEqual({ amount: 23, currency: "CNY", unit: "per piece", basis: "wholesale" });
    expect(localized.moqNote).toBe("No minimum order — single pieces ship.");
    expect(localized.photos).toEqual(fullProduct(completeZh).photos);
  });

  it("keeps the English colour name when its zh key is blank", () => {
    const zh = { ...completeZh, colors: { ...completeZh.colors, Navy: " " } };
    expect(localizeProduct(fullProduct(zh), "zh").colors).toEqual(["黑色", "Navy", "玫红"]);
  });

  it("falls back to the English record when there is no zh block", () => {
    const p = fullProduct();
    expect(localizeProduct(p, "zh")).toBe(p);
  });

  it("does not invent a design section the English record lacks", () => {
    const p = fullProduct(completeZh);
    p.design = undefined;
    expect(localizeProduct(p, "zh").design).toBeUndefined();
  });
});

describe("localizeCategory", () => {
  const category = {
    slug: "one-pieces",
    name: "One Pieces",
    description: "One piece suits for training and resort wear alike.",
    buyingGuide: "Decide coverage first, then the size run, then colourways.",
    locales: {
      zh: {
        name: "连体泳衣",
        description: "无论是日常训练还是度假穿着，连体泳衣都是最省心的选择。",
        buyingGuide: "先确定想要的遮盖程度，再看尺码表和颜色，最后核对起订方式。",
      },
    },
  } as unknown as Category;

  it("swaps name, description and buying guide", () => {
    const localized = localizeCategory(category, "zh");
    expect(localized.name).toBe("连体泳衣");
    expect(localized.slug).toBe("one-pieces");
  });

  it("returns the record untouched for the default locale", () => {
    expect(localizeCategory(category, "en")).toBe(category);
  });
});
