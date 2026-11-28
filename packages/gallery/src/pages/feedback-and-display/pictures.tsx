/* The picture components on the feedback and display page: a Picture that holds its box, PictureCards in a grid, a
 * PictureWall of mixed proportions with a caption and an action, and Swatches. The pictures are drawn inline. */

import { Picture, PictureCard, PictureWall, Swatch, Toggle } from "@basis/ui";
import { useState } from "react";
import type { ReactElement } from "react";

import { Section } from "#pages/section.tsx";

import { samples } from "./picture-samples.ts";
import type { Sample } from "./picture-samples.ts";

const [harbour, portrait, panorama, scroll, field] = samples;
/** The cards' pictures: two with their captions under them, the last with its caption over it. */
const cards = [harbour, portrait, panorama].filter((picture) => picture !== undefined);
/** The swatches' colours: the first pictures'. */
const swatches = [harbour, portrait, panorama, scroll, field].filter(
  (picture) => picture !== undefined,
);

function PictureExamples(): ReactElement {
  return (
    <div className="grid max-w-3xl grid-cols-1 gap-4 sm:grid-cols-3">
      {harbour === undefined ? null : <Picture {...harbour} />}
      {portrait === undefined ? null : <Picture {...portrait} position="top" />}
      {scroll === undefined ? null : (
        <div className="aspect-square">
          <Picture {...scroll} fill fit="contain" />
        </div>
      )}
    </div>
  );
}

function CardExamples(): ReactElement {
  return (
    <ul aria-label="Collections" className="grid max-w-4xl grid-cols-1 gap-4 sm:grid-cols-3">
      {cards.map((picture, index) => (
        <li className="flex" key={picture.id}>
          <PictureCard
            caption={index === cards.length - 1 ? "over" : "under"}
            href={`#${picture.id}`}
            meta="1880–1910 · Northern coasts"
            picture={picture}
            title={picture.alt.split(",")[0] ?? picture.alt}
          >
            Painters who set up their easels on the quay at first light.
          </PictureCard>
        </li>
      ))}
    </ul>
  );
}

/** The wall's caption: a picture's words, on its foot. */
function renderCaption(item: Sample): ReactElement {
  return <span className="text-sm">{item.alt}</span>;
}

/** The wall's action: a toggle that keeps a picture. */
function renderAction(item: Sample): ReactElement {
  return (
    <Toggle aria-label={`Keep ${item.alt}`} size="sm" variant="overlay">
      Keep
    </Toggle>
  );
}

function WallExample(): ReactElement {
  const [opened, setOpened] = useState("none yet");
  return (
    <div className="flex flex-col gap-2">
      <PictureWall
        items={samples}
        label="A wall of pictures"
        onOpen={(item) => {
          setOpened(item.alt);
        }}
        renderAction={renderAction}
        renderCaption={renderCaption}
        size="sm"
      />
      <p className="text-sm text-muted-foreground">Opened: {opened}</p>
    </div>
  );
}

function PicturesSection(): ReactElement {
  return (
    <Section
      title="Pictures"
      description="Picture holds its box before it loads, over its colour; PictureCard is a picture edge to edge with its caption; PictureWall lays pictures in justified rows; Swatch shows a colour as itself."
    >
      <PictureExamples />
      <CardExamples />
      <WallExample />
      <div className="flex flex-wrap items-center gap-3">
        {swatches.map((picture) => (
          <Swatch
            colour={picture.placeholder}
            key={picture.id}
            label={`Colour of ${picture.alt}`}
          />
        ))}
        <Swatch colour="#1f3f8f" label="Ultramarine" size="lg" />
        <Swatch colour="#c9a23f" label="Gold" size="sm" />
        <div className="w-40">
          <Swatch colour="#8f1d2c" label="Crimson lake" shape="bar" />
        </div>
      </div>
    </Section>
  );
}

export { PicturesSection };
