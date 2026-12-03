/**
 * The web app imports the EpochSpec contract. It does not redeclare it.
 * Time is years before 2000 CE (float64). This module never constructs a Date.
 */
export { EPOCHSPEC_VERSION } from "../../../packages/spec/src/types";

export type {
  EpochSpecVersion,
  ItemKind,
  ItemStatus,
  Overlay,
  OverlayKind,
  OverlaySpan,
  Precision,
  ScaleMode,
  SceneItem,
  SceneMeta,
  SceneSpec,
  SignificanceTier,
  Source,
  Suggestion,
  Track,
  Viewport,
} from "../../../packages/spec/src/types";
