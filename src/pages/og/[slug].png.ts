import type { APIRoute, GetStaticPaths } from "astro";
import { getCollection } from "astro:content";
import satori from "satori";
import { Resvg } from "@resvg/resvg-js";
import { formatYearMonthCompact } from "../../lib/diary";

let fontCache: ArrayBuffer | null = null;

async function getFont(): Promise<ArrayBuffer> {
  if (fontCache) return fontCache;
  const res = await fetch(
    "https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@900&display=swap"
  );
  const css = await res.text();
  const urlMatch = css.match(/src:\s*url\(([^)]+)\)/);
  if (!urlMatch) throw new Error("Failed to parse Google Fonts CSS");
  const fontRes = await fetch(urlMatch[1]);
  fontCache = await fontRes.arrayBuffer();
  return fontCache;
}

function extractFirstImageUrl(markdown: string): string | null {
  const imgMatch = markdown.match(/!\[[^\]]*\]\(([^)]+)\)/);
  if (imgMatch) return imgMatch[1];
  return null;
}

async function fetchImageAsDataUri(url: string): Promise<string | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const contentType = res.headers.get("content-type") ?? "image/jpeg";
    const buf = await res.arrayBuffer();
    const base64 = Buffer.from(buf).toString("base64");
    return `data:${contentType};base64,${base64}`;
  } catch {
    return null;
  }
}

export const getStaticPaths: GetStaticPaths = async () => {
  const entries = await getCollection("diary");
  return entries.map((entry) => ({
    params: { slug: entry.id },
    props: { body: entry.body ?? "" },
  }));
};

export const GET: APIRoute = async ({ params, props }) => {
  const slug = params.slug!;
  const label = formatYearMonthCompact(slug);
  const font = await getFont();
  const body = (props as { body: string }).body;

  const imageUrl = extractFirstImageUrl(body);
  const bgDataUri = imageUrl ? await fetchImageAsDataUri(imageUrl) : null;

  const bgChildren: any[] = [];

  if (bgDataUri) {
    bgChildren.push({
      type: "img",
      props: {
        src: bgDataUri,
        style: {
          position: "absolute",
          top: 0,
          left: 0,
          width: "100%",
          height: "100%",
          objectFit: "cover",
        },
      },
    });
    bgChildren.push({
      type: "div",
      props: {
        style: {
          position: "absolute",
          top: 0,
          left: 0,
          width: "100%",
          height: "100%",
          background: "rgba(0,0,0,0.45)",
        },
      },
    });
  }

  bgChildren.push({
    type: "div",
    props: {
      style: {
        position: "absolute",
        top: 0,
        left: 0,
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "0 30px",
      },
      children: {
        type: "div",
        props: {
          style: {
            fontSize: "340px",
            fontWeight: 900,
            color: "#ffffff",
            lineHeight: 1,
            letterSpacing: "-0.03em",
          },
          children: label,
        },
      },
    },
  });

  const svg = await satori(
    {
      type: "div",
      props: {
        style: {
          width: "100%",
          height: "100%",
          display: "flex",
          position: "relative",
          background: bgDataUri
            ? "#000"
            : "#00a728",
          fontFamily: "Noto Sans JP",
          overflow: "hidden",
        },
        children: bgChildren,
      },
    },
    {
      width: 1200,
      height: 630,
      fonts: [
        { name: "Noto Sans JP", data: font, weight: 900, style: "normal" },
      ],
    }
  );

  const resvg = new Resvg(svg, { fitTo: { mode: "width", value: 1200 } });
  const png = resvg.render().asPng();

  return new Response(png, {
    headers: { "Content-Type": "image/png" },
  });
};
