/* MakerCheckerBanner: four-eyes approval status banner that enforces submitter/approver separation in the UI. */

import type { ReactElement } from "react";

import { CircleCheckIcon } from "#vendor/lucide/circle-check.tsx";
import { CircleExclamationPointIcon } from "#vendor/lucide/circle-exclamation-point.tsx";
import { ClockIcon } from "#vendor/lucide/clock.tsx";

import { Alert, AlertAction, AlertDescription, AlertTitle } from "./alert.tsx";
import { Button } from "./button.tsx";
import { DateTime } from "./date-time.tsx";
import type { DateTimeValue } from "./date-time-text.ts";

/** Approval lifecycle state of a maker-checker workflow. */
type ApprovalStatus = "pending" | "approved" | "rejected";

interface MakerCheckerBannerProps {
  /** Current approval state of the record. */
  readonly status: ApprovalStatus;
  /** Name or identifier of the user who submitted the change (maker). */
  readonly submittedBy: string;
  /** Signed-in user name or identifier; when equal to `submittedBy`, approve/reject controls are disabled with a reason. */
  readonly currentUser?: string | undefined;
  /** Optional submission timestamp shown with zone via `DateTime`. */
  readonly submittedAt?: DateTimeValue | undefined;
  /** Optional reviewer name or identifier once approved or rejected (checker). */
  readonly reviewedBy?: string | undefined;
  /** Optional note or rejection reason. */
  readonly note?: string | undefined;
  /** Called when an eligible checker approves the change. */
  readonly onApprove?: (() => void) | undefined;
  /** Called when an eligible checker rejects the change. */
  readonly onReject?: (() => void) | undefined;
  /** Disables buttons and shows a spinner while the approval request is in flight. */
  readonly pending?: boolean | undefined;
  /** Optional placement classes on the alert. */
  readonly className?: string | undefined;
}

const variantByStatus: Readonly<Record<ApprovalStatus, "warning" | "success" | "destructive">> = {
  approved: "success",
  pending: "warning",
  rejected: "destructive",
};

const titleByStatus: Readonly<Record<ApprovalStatus, string>> = {
  approved: "Approved",
  pending: "Pending four-eyes approval",
  rejected: "Rejected",
};

function StatusIcon({ status }: { readonly status: ApprovalStatus }): ReactElement {
  if (status === "approved") {
    return <CircleCheckIcon />;
  }
  return status === "rejected" ? <CircleExclamationPointIcon /> : <ClockIcon />;
}

function ReviewActions({
  sameUser,
  pending,
  onApprove,
  onReject,
}: {
  readonly sameUser: boolean;
  readonly pending: boolean;
  readonly onApprove: (() => void) | undefined;
  readonly onReject: (() => void) | undefined;
}): ReactElement | null {
  if (onApprove === undefined && onReject === undefined) {
    return null;
  }
  const reason = sameUser ? "The submitter cannot approve or reject their own change." : undefined;
  return (
    <AlertAction>
      {onReject === undefined ? null : (
        <Button
          size="xs"
          variant="outline"
          disabled={sameUser || pending}
          disabledReason={reason}
          onClick={onReject}
        >
          Reject
        </Button>
      )}
      {onApprove === undefined ? null : (
        <Button
          size="xs"
          disabled={sameUser}
          disabledReason={reason}
          pending={pending}
          onClick={onApprove}
        >
          Approve
        </Button>
      )}
    </AlertAction>
  );
}

/** Displays four-eyes approval status and disables self-approval when `currentUser` matches `submittedBy`.
 *
 * @use At the top of a trade ticket, wire, or reference-data detail page awaiting a second reviewer's sign-off. Pair
 * with `AuditDiff` to show what changed.
 * @see AuditDiff, Alert, TypedConfirmDialog
 *
 * @example
 * ```tsx
 * import { MakerCheckerBanner } from "@basis/ui";
 *
 * <MakerCheckerBanner
 *   status="pending"
 *   submittedBy="A. Rivera"
 *   currentUser="M. Patel"
 *   onApprove={() => undefined}
 *   onReject={() => undefined}
 * />;
 * ```
 */
function MakerCheckerBanner({
  status,
  submittedBy,
  currentUser,
  submittedAt,
  reviewedBy,
  note,
  onApprove,
  onReject,
  pending = false,
  className,
}: MakerCheckerBannerProps): ReactElement {
  const sameUser = currentUser !== undefined && currentUser === submittedBy;
  return (
    <Alert
      variant={variantByStatus[status]}
      data-slot="maker-checker-banner"
      data-approval-status={status}
      className={className}
    >
      <StatusIcon status={status} />
      <AlertTitle>{titleByStatus[status]}</AlertTitle>
      <AlertDescription>
        <span>
          Submitted by {submittedBy}
          {submittedAt === undefined ? null : (
            <>
              {" "}
              at <DateTime value={submittedAt} showZone />
            </>
          )}
          {reviewedBy === undefined ? null : ` · Reviewed by ${reviewedBy}`}
          {note === undefined ? null : ` — ${note}`}
        </span>
      </AlertDescription>
      {status === "pending" ? (
        <ReviewActions
          sameUser={sameUser}
          pending={pending}
          onApprove={onApprove}
          onReject={onReject}
        />
      ) : null}
    </Alert>
  );
}

export { MakerCheckerBanner };
export type { ApprovalStatus, MakerCheckerBannerProps };
