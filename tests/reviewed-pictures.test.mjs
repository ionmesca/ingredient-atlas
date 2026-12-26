import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { readFileSync, readdirSync } from "node:fs"
import test from "node:test"
import sharp from "sharp"
import { getIngredientImage, loadManifest } from "../src/index.js"

const root = new URL("../", import.meta.url)
const pictures = JSON.parse(readFileSync(new URL("data/reviewed-pictures.json", root), "utf8"))
const variant = "reviewedWebp512"

test("all approved pictures resolve to their exact transparent WebPs", async () => {
  const files = new Set()
  for (const [slug, item] of Object.entries(pictures)) {
    const photo = getIngredientImage(slug, { variant })
    assert.equal(photo?.slug, slug)
    assert.equal(getIngredientImage(slug)?.path, photo.path)
    assert.equal(photo.path, `data/reviewed/${item.sha256}.webp`)
    assert.match(photo.review.reviewSha256, /^[0-9a-f]{64}$/)
    const bytes = readFileSync(new URL(photo.path, root))
    assert.equal(bytes.length, item.bytes)
    assert.equal(createHash("sha256").update(bytes).digest("hex"), item.sha256)
    const { format, width, height, hasAlpha } = await sharp(bytes).metadata()
    assert.deepEqual([format, width, height, hasAlpha], ["webp", 512, 512, true])
    files.add(`${item.sha256}.webp`)
  }
  assert.deepEqual(files, new Set(readdirSync(new URL("data/reviewed/", root))))
})

test("prefer the exact cut, preserve aliases and keep dataset URLs valid", () => {
  assert.equal(getIngredientImage("bacon rashers").path, getIngredientImage("bacon").path)
  assert.notEqual(getIngredientImage("bacon-bits").path, getIngredientImage("bacon").path)
  assert.notEqual(getIngredientImage("boneless pork chops").path, getIngredientImage("pork chops").path)
  assert.equal(getIngredientImage("bacon", { variant, kind: "pet" }), null)
  assert.equal(getIngredientImage("missing-picture-123", { variant }), null)
  const baseUrl = "https://example.org/files/"
  const original = loadManifest().recordsBySlug.bacon.images.webp512
  assert.equal(getIngredientImage("bacon", { baseUrl }).url, baseUrl + original.path)
  assert.equal(getIngredientImage("bacon", { variant: "webp512" }).sha256, original.sha256)
  assert.equal(getIngredientImage("bacon", { baseUrl, variant }).url, baseUrl + getIngredientImage("bacon").path)
})
