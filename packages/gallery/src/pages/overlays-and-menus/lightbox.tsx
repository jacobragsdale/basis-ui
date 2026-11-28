/* Lightbox on the overlays and menus page: a picture opened large, with its story in the side panel and previous and
 * next stepping through a few drawn pictures. It opens alone when the axe check pictures its section. */

import { Button, Lightbox, TypographyEyebrow, TypographyH2, TypographyP } from "@basis/ui";
import { useState } from "react";
import type { ReactElement } from "react";

import { samples } from "#pages/feedback-and-display/picture-samples.ts";
import { Section } from "#pages/section.tsx";
import { usePictured } from "#pages/shot.ts";

function LightboxSection(): ReactElement {
  const pictured = usePictured();
  const [open, setOpen] = useState(pictured);
  const [at, setAt] = useState(0);
  const picture = samples[at] ?? samples[0];
  const step = (by: number): void => {
    setAt((current) => (current + by + samples.length) % samples.length);
  };
  return (
    <Section
      title="Lightbox"
      description="A picture as large as the window allows, on the page's background, with its story beside it and previous and next over its edges and on the arrow keys."
    >
      <div>
        <Button
          onClick={() => {
            setOpen(true);
          }}
          variant="outline"
        >
          Open the picture
        </Button>
      </div>
      {picture === undefined ? null : (
        <Lightbox
          onNext={() => {
            step(1);
          }}
          onOpenChange={setOpen}
          onPrevious={() => {
            step(-1);
          }}
          open={open}
          picture={picture}
          title={picture.alt}
        >
          <TypographyEyebrow>Northern coasts · 1890</TypographyEyebrow>
          <TypographyH2>{picture.alt.split(",")[0]}</TypographyH2>
          <TypographyP>
            The first light on the masts, painted from the quay before the boats went out.
          </TypographyP>
        </Lightbox>
      )}
    </Section>
  );
}

export { LightboxSection };
