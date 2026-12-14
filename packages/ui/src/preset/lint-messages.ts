/* Error messages for @shadcn/lint rules in app code. */

const placement = "give className only margin, width, and flex or grid placement";

const restyleFallback = `ERROR "{{className}}" restyles <{{component}}>, whose look is its own: set its variant or size, and ${placement}.`;

const rawColour =
  "ERROR \"{{className}}\" is not a colour or shadow of @basis/ui's theme, whose tokens follow the user's theme and mode: name a colour by what it means, as text-loss or bg-destructive for red, text-gain or bg-success for green, bg-warning for amber, bg-info or bg-primary for blue, text-muted-foreground, bg-muted or border-edge for grey, and text-foreground or bg-background for black and white; a status is a Badge or Alert variant, and a shadow shadow-sm or shadow-md.";

const unknownClass =
  "ERROR \"{{className}}\" is no class or variant @basis/ui's theme generates, and an app declares none of its own: fix its spelling (closest: {{suggestion|none}}), or take the look from a component's variant or a theme token.";

const arbitraryValue =
  "ERROR \"{{className}}\" is a value off @basis/ui's theme, and an app declares no tokens or scales of its own: use {{suggestions|the theme's nearest step or token}} instead, and for a colour the token named by its meaning, as text-loss for red or bg-muted for grey.";

const inlineStyle =
  "ERROR this style sets {{property|CSS of its own}} outside @basis/ui's theme: a style may set only a CSS variable that a class reads, as --fill read by w-(--fill), to a size and never a colour, and every other look comes from a component's variant or a theme token.";

export { arbitraryValue, inlineStyle, rawColour, restyleFallback, unknownClass };
