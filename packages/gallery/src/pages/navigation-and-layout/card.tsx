/* Card on the navigation and layout page: both sizes, with and without its optional parts, then the flat and inset
 * variants inside a card, and a header band. */

import {
  Badge,
  Button,
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@basis/ui";
import type { ReactElement } from "react";

import { Section } from "#pages/section.tsx";

const cardSizes = ["default", "sm"] as const;

/** A card with a header band, holding a flat card and an inset one. */
function CardVariants(): ReactElement {
  return (
    <Card>
      <CardHeader variant="band">
        <CardTitle>Curve, 2s10s</CardTitle>
        <CardDescription>A header band, for a card that holds a chart or a grid</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="grid gap-4 sm:grid-cols-2">
          <Card variant="flat" size="sm">
            <CardHeader>
              <CardTitle>Flat</CardTitle>
              <CardDescription>An edge and no shadow, inside a card</CardDescription>
            </CardHeader>
          </Card>
          <Card variant="inset" size="sm">
            <CardHeader>
              <CardTitle>Inset</CardTitle>
              <CardDescription>A muted well, such as a list of fields</CardDescription>
            </CardHeader>
          </Card>
        </div>
      </CardContent>
    </Card>
  );
}

function CardSection(): ReactElement {
  return (
    <Section
      title="Card"
      description="A raised panel that groups one subject's content. size=sm tightens its spacing; variant=flat drops the shadow for a card inside a card, variant=inset is a muted well, and CardHeader variant=band sets the title on a muted strip."
    >
      <div className="grid items-start gap-4 md:grid-cols-2">
        {cardSizes.map((size) => (
          <Card key={size} size={size}>
            <CardHeader>
              <CardTitle>Desk exposure</CardTitle>
              <CardDescription>As of the close, size {size}</CardDescription>
              <CardAction>
                <Badge variant="info">Indicative</Badge>
              </CardAction>
            </CardHeader>
            <CardContent>
              <p>Net exposure is within the desk&apos;s limit for every sector.</p>
            </CardContent>
            <CardFooter>
              <Button variant="outline" size="sm">
                Open positions
              </Button>
            </CardFooter>
          </Card>
        ))}
        <Card>
          <CardHeader>
            <CardTitle>A title and a description</CardTitle>
            <CardDescription>With no action, content or footer</CardDescription>
          </CardHeader>
        </Card>
        <Card>
          <CardContent>
            <p>Content alone, with no header or footer.</p>
          </CardContent>
        </Card>
        <CardVariants />
      </div>
    </Section>
  );
}

export { CardSection };
