import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"

const manifestPath = fileURLToPath(new URL("../data/manifest.compact.json", import.meta.url))

let cachedManifest
let reviewedPictures

export function loadManifest() {
  if (!cachedManifest) {
    cachedManifest = JSON.parse(readFileSync(manifestPath, "utf8"))
  }
  return cachedManifest
}

export function normalizeIngredientSlug(value) {
  return normalizeCatalogSlug(value)
}

export function normalizeCatalogSlug(value) {
  return String(value ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-")
}

export function getIngredientImage(value, options = {}) {
  return getCatalogItemImage(value, options)
}

export function getCatalogItemImage(value, options = {}) {
  const manifest = loadManifest()
  const slug = normalizeCatalogSlug(value)
  const record = manifest.recordsBySlug[slug] ?? manifest.aliases[slug]
  // Dataset hosts may only carry the original variants. Never silently send a
  // request for a repository file to an existing dataset URL.
  const reviewed = options.variant === "reviewedWebp512"
  if (reviewed || (!options.baseUrl && !options.variant)) {
    reviewedPictures ??= JSON.parse(readFileSync(new URL("../data/reviewed-pictures.json", import.meta.url), "utf8"))
    const key = record?.slug ?? slug
    if (Object.hasOwn(reviewedPictures, key)) {
      if (options.kind && options.kind !== "food") return null
      const picture = reviewedPictures[key]
      const path = `data/reviewed/${picture.sha256}.webp`
      return {
        slug: key,
        displayName: picture.displayName,
        kind: "food",
        category: picture.category,
        path,
        url: options.baseUrl ? joinUrl(options.baseUrl, path) : undefined,
        sha256: picture.sha256,
        license: { status: "CC0-1.0", recommended: "CC0-1.0" },
        review: {
          imageJobStatus: "approved",
          datasetStatus: "reviewed-picture",
          duplicateApprovedJobs: 0,
          reviewSha256: picture.reviewSha256,
          method: picture.method,
        },
      }
    }
    if (reviewed) return null
  }

  if (!record) return null
  if (options.kind && resolveRecordKind(record) !== options.kind) return null

  const variant = options.variant ?? "webp512"
  const image = record.images[variant]
  if (!image) return null

  return {
    slug: record.slug,
    displayName: record.displayName,
    kind: resolveRecordKind(record),
    category: record.category,
    path: image.path,
    url: options.baseUrl ? joinUrl(options.baseUrl, image.path) : undefined,
    sha256: image.sha256,
    license: record.license,
    review: record.review,
  }
}

export function listIngredientImages() {
  return listCatalogItemImages({ kind: "food" })
}

export function listCatalogItemImages(options = {}) {
  const records = Object.values(loadManifest().recordsBySlug)
  if (!options.kind) return records
  return records.filter((record) => resolveRecordKind(record) === options.kind)
}

function resolveRecordKind(record) {
  return record.kind ?? "food"
}

export function listCatalogKinds() {
  return [...new Set(Object.values(loadManifest().recordsBySlug).map(resolveRecordKind))].sort()
}

function joinUrl(baseUrl, path) {
  return `${String(baseUrl).replace(/\/+$/, "")}/${String(path).replace(/^\/+/, "")}`
}
