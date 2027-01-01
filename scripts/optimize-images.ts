// Generate responsive WebP derivatives without changing the source PNG files.
// Quarto calls this before rendering. ImageMagick 7 is optional: a missing
// executable or a conversion failure leaves the original image as a fallback.
const widths = [480, 960, 1440];
const variantRoot = "files/image-variants";
const manifestFile = variantRoot + "/manifest.json";

async function exists(file) {
  try { return (await Deno.stat(file)).isFile; }
  catch (error) { if (error instanceof Deno.errors.NotFound) return false; throw error; }
}

async function sha256(file) {
  const bytes = await Deno.readFile(file);
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, "0")).join("");
}

async function magick(args) {
  const result = await new Deno.Command("magick", { args, stdout: "piped", stderr: "piped" }).output();
  if (!result.success) throw new Error(new TextDecoder().decode(result.stderr).trim());
  return new TextDecoder().decode(result.stdout).trim();
}

export async function generateImageVariants(root = ".") {
  const path = file => root + "/" + file;
  let previous = {};
  try {
    const manifest = JSON.parse(await Deno.readTextFile(path(manifestFile)));
    if (manifest.version === 1) previous = manifest.images || {};
  } catch (error) {
    if (!(error instanceof Deno.errors.NotFound)) console.warn("Image manifest will be rebuilt:", String(error));
  }
  const inputs = [];
  if (await exists(path("files/images/Hero.png"))) inputs.push("files/images/Hero.png");
  for await (const entry of Deno.readDir(path("posts"))) {
    const file = "posts/" + entry.name + "/featured.png";
    if (entry.isDirectory && await exists(path(file))) inputs.push(file);
  }
  inputs.sort();
  const images = {};
  let converted = 0, missing = 0;
  let available;
  // Keep concurrency conservative: large PNGs may need significant decoding memory.
  for (let i = 0; i < inputs.length; i += 3) {
    await Promise.all(inputs.slice(i, i + 3).map(async file => {
      const hash = await sha256(path(file));
      const cached = previous[file];
      if (cached?.sha256 === hash && cached.variants?.length &&
          (await Promise.all(cached.variants.map(variant => exists(path(variant.path))))).every(Boolean)) {
        images[file] = cached;
        return;
      }
      try {
        if (available === false) { missing++; return; }
        if (available === undefined) {
          try { await magick(["-version"]); available = true; }
          catch (_) { available = false; missing++; return; }
        }
        const [width, height] = (await magick(["identify", "-ping", "-format", "%w %h", path(file)])).split(/\s+/).map(Number);
        if (!(width > 0 && height > 0)) throw new Error("Image dimensions are invalid");
        const folder = file === "files/images/Hero.png" ? "hero" : file.split("/")[1];
        const directory = variantRoot + "/" + folder;
        await Deno.mkdir(path(directory), { recursive: true });
        const variants = [];
        const sizes = [...new Set(widths.map(w => Math.min(w, width)))];
        for (const w of sizes) {
          const target = directory + "/" + w + "-" + hash.slice(0, 12) + ".webp";
          const temporary = target + ".tmp.webp";
          // Retain colour and the portrait's transparency; no cropping or upscaling.
          await magick([path(file), "-resize", w + "x>", "-define", "webp:method=6",
            "-define", "webp:alpha-quality=100", "-quality", "88", path(temporary)]);
          const [actualWidth, actualHeight] = (await magick(["identify", "-ping", "-format", "%w %h", path(temporary)])).split(/\s+/).map(Number);
          if (actualWidth !== w || Math.abs(actualHeight - height * w / width) > 1) throw new Error("Unexpected resized dimensions");
          await Deno.rename(path(temporary), path(target));
          variants.push({ path: target, width: actualWidth, height: actualHeight,
            bytes: (await Deno.stat(path(target))).size });
        }
        images[file] = { sha256: hash, width, height, variants };
        converted++;
      } catch (error) {
        missing++;
        console.warn("Using original image " + file + ": " + String(error));
      }
    }));
  }
  const sorted = Object.fromEntries(Object.entries(images).sort(([a], [b]) => a.localeCompare(b, "en")));
  // Stable manifest; a no-op build does not rewrite a file.
  const manifest = JSON.stringify({ version: 1, images: sorted }, null, 2) + "\n";
  await Deno.mkdir(path(variantRoot), { recursive: true });
  let before = "";
  try { before = await Deno.readTextFile(path(manifestFile)); }
  catch (error) { if (!(error instanceof Deno.errors.NotFound)) throw error; }
  if (before !== manifest) await Deno.writeTextFile(path(manifestFile), manifest);
  console.log("Image variants: " + Object.keys(images).length + " ready, " + converted + " generated, " + missing + " original-only.");
  if (missing && available === false) console.warn("Install ImageMagick 7 (magick) to generate new responsive images; existing artwork is preserved.");
  return { images: sorted, converted, missing };
}
if (import.meta.main) await generateImageVariants();
