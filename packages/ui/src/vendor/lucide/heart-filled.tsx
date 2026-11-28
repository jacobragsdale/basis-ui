// lucide-react 1.70.0's `heart` icon (ISC; see LICENSE beside this file), its shape filled.

import type { ReactElement } from "react";

import { Icon } from "./icon.tsx";
import type { IconProps } from "./icon.tsx";

/** lucide's `heart`, filled with the text's colour: a heart that is chosen, beside `HeartIcon`'s outline, which is not. lucide has no filled icons, so this one is its shape with a fill. */
function HeartFilledIcon(props: IconProps): ReactElement {
  return (
    <Icon {...props}>
      <path
        d="M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5"
        fill="currentColor"
      />
    </Icon>
  );
}

export { HeartFilledIcon };
