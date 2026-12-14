import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const root = path.resolve("public/brand-kit");
const file = (name) => path.join(root, name);
const read = (name) => fs.readFile(file(name), "utf8");
const write = (name, data) => fs.writeFile(file(name), data);
const light = await read("01-icons/mark-only/linkedloom-mark-light-bg.svg");
const dark = await read("01-icons/mark-only/linkedloom-mark-dark-bg.svg");
const teal = light.replaceAll("#20242B", "#357D72");
const icons = [
  ["light", light, "#F7F8FA"],
  ["dark", dark, "#0B0B0C"],
  ["teal", teal, "#E8F3F0"],
];

for (const [name, source, background] of icons) {
  const base = "01-icons/" + name + "/linkedloom-icon-" + name;
  const svg = source.replace('width="320" height="320"', 'width="512" height="512"');
  await write(base + ".svg", svg);
  for (const size of [512, 1024]) {
    await write(base + "-" + size + ".png", await sharp(Buffer.from(svg)).resize(size, size).png().toBuffer());
  }
  await write(base + "-1024.jpg", await sharp(Buffer.from(svg)).resize(1024, 1024)
    .flatten({ background }).jpeg({ quality: 92 }).toBuffer());
}

const paths = (source) => [...source.matchAll(/<path[^>]+\/>/g)].map((match) => match[0]).join("\n    ");
for (const [name, mark, background] of [
  ["light", light, "#F7F8FA"],
  ["dark", dark, "#0B0B0C"],
  ["teal-light", light, "#F7F8FA"],
]) {
  const base = "02-horizontal-logos/linkedloom-logo-" + name;
  const original = await read(base + ".svg");
  const group = '<g transform="translate(64, 22) scale(0.55)">\n    ' + paths(mark) + '\n  </g>';
  const svg = original.replace(/<g transform="translate\(64, 60\) scale\(0\.390625\)">[\s\S]*?<\/g>/, group);
  await write(base + ".svg", svg);
  const { width, height } = await sharp(file(base + "-2000.png")).metadata();
  await write(base + "-2000.png", await sharp(Buffer.from(svg)).resize(width, height).png().toBuffer());
  await write(base + "-2000.jpg", await sharp(Buffer.from(svg)).resize(width, height)
    .flatten({ background }).jpeg({ quality: 92 }).toBuffer());
}

const favicon = light.replace('width="320" height="320"', 'width="512" height="512"')
  .replace('fill="#20242B"', 'class="ink" fill="#20242B"')
  .replace('fill="none">', 'fill="none"><style>@media (prefers-color-scheme: dark) { .ink { fill: #EDEDEE; } }</style>');
await write("03-favicons/favicon.svg", favicon);
for (const [name, size] of [
  ["favicon-16x16.png", 16], ["favicon-32x32.png", 32], ["favicon-48x48.png", 48],
  ["apple-touch-icon.png", 180], ["android-chrome-192x192.png", 192], ["android-chrome-512x512.png", 512],
]) {
  await write("03-favicons/" + name, await sharp(Buffer.from(light)).resize(size, size).png().toBuffer());
}
const sizes = [16, 32, 48, 64];
const pngs = await Promise.all(sizes.map((size) => sharp(Buffer.from(light)).resize(size, size).png().toBuffer()));
const header = Buffer.alloc(6 + sizes.length * 16);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(sizes.length, 4);
let offset = header.length;
sizes.forEach((size, index) => {
  const at = 6 + index * 16;
  header.writeUInt8(size, at);
  header.writeUInt8(size, at + 1);
  header.writeUInt16LE(1, at + 4);
  header.writeUInt16LE(32, at + 6);
  header.writeUInt32LE(pngs[index].length, at + 8);
  header.writeUInt32LE(offset, at + 12);
  offset += pngs[index].length;
});
await write("03-favicons/favicon.ico", Buffer.concat([header, ...pngs]));

for (const [name, mark, background] of [
  ["light", light, "#F7F8FA"],
  ["dark", dark, "#0B0B0C"],
]) {
  const base = "04-social-and-brand/og-image-" + name + "-1200x630";
  const original = await fs.readFile(file(base + ".png"));
  const cover = Buffer.from('<svg width="160" height="160"><rect width="160" height="160" fill="' + background + '"/></svg>');
  const markPng = await sharp(Buffer.from(mark)).resize(140, 140).png().toBuffer();
  const updated = await sharp(original).composite([
    { input: cover, left: 100, top: 170 },
    { input: markPng, left: 110, top: 180 },
  ]).png().toBuffer();
  await write(base + ".png", updated);
  await write(base + ".jpg", await sharp(updated).flatten({ background }).jpeg({ quality: 92 }).toBuffer());
}

for (const [name, mark] of [["light", light], ["dark", dark], ["teal", teal]]) {
  await write("04-social-and-brand/social-avatar-" + name + "-800x800.png",
    await sharp(Buffer.from(mark)).resize(800, 800).png().toBuffer());
}

const manifest = JSON.parse(await read("03-favicons/site.webmanifest"));
manifest.background_color = "#F7F8FA";
await write("03-favicons/site.webmanifest", JSON.stringify(manifest, null, 2) + "\n");
await fs.copyFile(file("03-favicons/favicon.ico"), "app/favicon.ico");
await fs.copyFile(file("03-favicons/favicon.svg"), "app/icon.svg");
await fs.copyFile(file("03-favicons/apple-touch-icon.png"), "app/apple-icon.png");
await fs.copyFile(file("04-social-and-brand/og-image-light-1200x630.png"), "app/opengraph-image.png");
await fs.copyFile(file("04-social-and-brand/og-image-light-1200x630.png"), "app/twitter-image.png");
const appManifest = { ...manifest, icons: manifest.icons.map((icon) => ({ ...icon, src: "/brand-kit/03-favicons" + icon.src })) };
await fs.writeFile("public/site.webmanifest", JSON.stringify(appManifest, null, 2) + "\n");
console.log("Updated box-free brand assets.");
