import { readFileSync } from "node:fs";
import path from "node:path";

import brand from "../../../brand.config";
import { Atlas } from "../components/Atlas";

function brandMark(): string {
  return readFileSync(path.join(process.cwd(), "../../brand/logo.svg"), "utf8");
}

export default function Page() {
  return <Atlas logoSvg={brandMark()} name={brand.name} tagline={brand.tagline} />;
}
