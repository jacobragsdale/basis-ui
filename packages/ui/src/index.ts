/* `@basis/ui`: core Ink design system, desktop UI primitives, numbers/formatting, and app shell. */

// Forms and inputs.
export { Button } from "./components/button.tsx";
export { ButtonGroup, ButtonGroupSeparator, ButtonGroupText } from "./components/button-group.tsx";
export { ButtonLink } from "./components/button-link.ts";
export { Checkbox } from "./components/checkbox.tsx";
export {
  Combobox,
  ComboboxCollection,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxGroup,
  ComboboxInput,
  ComboboxItem,
  ComboboxLabel,
  ComboboxList,
  ComboboxSeparator,
  ComboboxTrigger,
  ComboboxValue,
} from "./components/combobox.tsx";
export { useComboboxAnchor } from "./components/combobox-anchor.ts";
export { ComboboxChip, ComboboxChips, ComboboxChipsInput } from "./components/combobox-chips.tsx";
export {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSeparator,
  FieldSet,
  FieldTitle,
} from "./components/field.tsx";
export { Input } from "./components/input.tsx";
export {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
  InputGroupText,
  InputGroupTextarea,
} from "./components/input-group.tsx";
export { Label } from "./components/label.tsx";
export {
  MultiSelect,
  type MultiSelectOption,
  type MultiSelectProps,
} from "./components/multi-select.tsx";
export {
  NativeSelect,
  NativeSelectOptGroup,
  NativeSelectOption,
} from "./components/native-select.tsx";
export { RadioGroup, RadioGroupItem } from "./components/radio-group.tsx";
export type { RadioGroupItemProps, RadioGroupProps } from "./components/radio-group.tsx";
export {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectScrollDownButton,
  SelectScrollUpButton,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "./components/select.tsx";
export { Slider, type SliderProps } from "./components/slider.tsx";
export { Switch } from "./components/switch.tsx";
export { Textarea } from "./components/textarea.tsx";
export { Toggle } from "./components/toggle.tsx";
export {
  ToggleGroup,
  ToggleGroupItem,
  type ToggleGroupItemProps,
  type ToggleGroupProps,
} from "./components/toggle-group.tsx";
export { Toolbar, ToolbarButton, ToolbarGroup, ToolbarSeparator } from "./components/toolbar.tsx";

// Overlays and menus.
export {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogOverlay,
  AlertDialogPortal,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "./components/alert-dialog.tsx";
export {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandList,
  CommandSeparator,
} from "./components/command.tsx";
export { CommandDialog } from "./components/command-dialog.tsx";
export { CommandItem, CommandShortcut } from "./components/command-item.tsx";
export {
  ContextMenu,
  ContextMenuCheckboxItem,
  ContextMenuContent,
  ContextMenuGroup,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuPortal,
  ContextMenuRadioGroup,
  ContextMenuRadioItem,
  ContextMenuSeparator,
  ContextMenuShortcut,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
  type ContextMenuRadioGroupProps,
  type ContextMenuRadioItemProps,
} from "./components/context-menu.tsx";
export {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
} from "./components/dialog.tsx";
export {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuPortal,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "./components/dropdown-menu.tsx";
export {
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  type DropdownMenuRadioGroupProps,
  type DropdownMenuRadioItemProps,
} from "./components/dropdown-menu-radio.tsx";
export { HoverCard, HoverCardContent, HoverCardTrigger } from "./components/hover-card.tsx";
export {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "./components/popover.tsx";
export {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "./components/sheet.tsx";
export { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "./components/tooltip.tsx";

// Navigation and layout.
export {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "./components/accordion.tsx";
export {
  Breadcrumb,
  BreadcrumbEllipsis,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "./components/breadcrumb.tsx";
export {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "./components/card.tsx";
export { Collapsible, CollapsibleContent, CollapsibleTrigger } from "./components/collapsible.tsx";
export {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "./components/pagination.tsx";
export {
  pageSearchSchema,
  usePageSearch,
  type PageSearch,
  type PageSearchOptions,
  type PageSearchSchema,
} from "./components/pagination-search.ts";
export { ScrollArea, ScrollBar } from "./components/scroll-area.tsx";
export { Separator } from "./components/separator.tsx";
export {
  Sidebar,
  SidebarInset,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
} from "./components/sidebar.tsx";
export {
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarInput,
  SidebarSeparator,
} from "./components/sidebar-sections.tsx";
export { useSidebar, type SidebarContextProps } from "./components/sidebar-context.ts";
export {
  SidebarGroup,
  SidebarGroupAction,
  SidebarGroupContent,
  SidebarGroupLabel,
} from "./components/sidebar-group.tsx";
export {
  SidebarMenu,
  SidebarMenuAction,
  SidebarMenuBadge,
  SidebarMenuItem,
  SidebarMenuSkeleton,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
} from "./components/sidebar-menu.tsx";
export { SidebarMenuButton } from "./components/sidebar-menu-button.tsx";
export {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  type TabsContentProps,
  type TabsProps,
  type TabsTriggerProps,
} from "./components/tabs.tsx";

// Feedback and display.
export { Alert, AlertAction, AlertDescription, AlertTitle } from "./components/alert.tsx";
export {
  Avatar,
  AvatarBadge,
  AvatarFallback,
  AvatarGroup,
  AvatarGroupCount,
  AvatarImage,
} from "./components/avatar.tsx";
export { Badge } from "./components/badge.tsx";
export {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "./components/empty.tsx";
export { Kbd, KbdGroup } from "./components/kbd.tsx";
export {
  Progress,
  ProgressIndicator,
  ProgressLabel,
  ProgressTrack,
  ProgressValue,
} from "./components/progress.tsx";
export { Skeleton } from "./components/skeleton.tsx";
export { Spinner } from "./components/spinner.tsx";
export {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "./components/table.tsx";
export {
  Toast,
  ToastAction,
  ToastClose,
  ToastContent,
  ToastDescription,
  ToastPortal,
  ToastProvider,
  ToastTitle,
  ToastViewport,
  Toaster,
} from "./components/toast.tsx";
export {
  createToastManager,
  toast,
  toastUndo,
  useToastManager,
  type ToastUndoOptions,
} from "./components/toast-manager.ts";
export {
  TypographyEyebrow,
  TypographyH1,
  TypographyH2,
  TypographyH3,
  TypographyH4,
  TypographyInlineCode,
  TypographyLead,
  TypographyList,
  TypographyMuted,
  TypographyP,
} from "./components/typography.ts";
export { TextLink } from "./components/text-link.ts";

// Numbers, dates and forms.
export { AmountInput } from "./components/amount-input.tsx";
export { amountSchema, type AmountBounds } from "./components/amount-schema.ts";
export { DatePicker, type DatePickerProps } from "./components/date-picker.tsx";
export { DateTime } from "./components/date-time.tsx";
export type { DateTimePart, DateTimeValue } from "./components/date-time-text.ts";
export { Bps, Money, Num, Pct, Price32 } from "./components/num.tsx";
export {
  numberText,
  type NumberFormat,
  type NumberTextFormat,
  type NumericValue,
} from "./components/num-text.ts";
export {
  displayFormatMetadata,
  displayFormatSchema,
  readDisplayFormat,
  type DisplayFormat,
} from "./format/display-format.ts";
export {
  FormErrorSummary,
  type FormErrorSummaryProps,
  type SummaryFieldError,
} from "./components/form-error-summary.tsx";
export { focusFirstInvalidField } from "./components/form-focus.ts";
export {
  UnsavedChangesGuard,
  type UnsavedChangesGuardProps,
} from "./components/unsaved-changes-guard.tsx";
export {
  TypedConfirmDialog,
  type TypedConfirmDialogProps,
} from "./components/typed-confirm-dialog.tsx";

// Shell, data display, and workbench primitives.
export { AppShell, type AppShellProps } from "./components/app-shell.tsx";
export { AppSidebar, type AppSidebarProps } from "./components/app-sidebar.tsx";
export { CommandPalette, type PaletteCommand } from "./components/command-palette.tsx";
export { usePageCommands } from "./components/command-palette-context.ts";
export { Page, type PageProps } from "./components/page.tsx";
export { RouteBreadcrumbs } from "./components/route-breadcrumbs.tsx";
export { useRouteEntries, type RouteEntry } from "./components/route-entries.ts";
export { ShortcutProvider, ShortcutScope } from "./components/shortcuts.tsx";
export { useShortcut, type Shortcut } from "./components/shortcuts-context.ts";
export { UserMenu } from "./components/user-menu.tsx";
export { CellBar, type CellBarProps } from "./components/cell-bar.tsx";
export { CopyButton, type CopyButtonProps } from "./components/copy-button.tsx";
export {
  DescriptionList,
  type DescriptionItem,
  type DescriptionListProps,
} from "./components/description-list.tsx";
export { MetricStrip, type Metric, type MetricStripProps } from "./components/metric-strip.tsx";
export { QueryState, type QueryLike, type QueryStateProps } from "./components/query-state.tsx";
export { SectionHeader, type SectionHeaderProps } from "./components/section-header.tsx";
export {
  StatCard,
  type StatCardProps,
  type StatChange,
  type StatComparison,
} from "./components/stat-card.tsx";
export { StatusDot, type StatusDotProps } from "./components/status-dot.tsx";
export type { CssVariable } from "./components/css-variables.ts";

// Icons, lucide's under lucide's names. An app that needs another imports it from lucide-react.
export {
  AlertCircleIcon,
  AlertTriangleIcon,
  ArrowDownIcon,
  ArrowDownWideNarrowIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
  ArrowUpDownIcon,
  ArrowUpIcon,
  ArrowUpNarrowWideIcon,
  ArrowUpRightIcon,
  BarChart3Icon,
  CalendarIcon,
  CandlestickChartIcon,
  ChartCandlestickIcon,
  ChartColumnIcon,
  ChartLineIcon,
  ChartPieIcon,
  ChartScatterIcon,
  CheckCircle2Icon,
  CheckCircleIcon,
  CheckIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronUpIcon,
  ChevronsDownUpIcon,
  ChevronsLeftIcon,
  ChevronsRightIcon,
  ChevronsUpDownIcon,
  CircleAlertIcon,
  CircleCheckBigIcon,
  CircleCheckIcon,
  CircleExclamationPointIcon,
  CircleIcon,
  CircleXIcon,
  ClockIcon,
  Columns3Icon,
  CompassIcon,
  CopyIcon,
  DownloadIcon,
  EditIcon,
  EllipsisIcon,
  EllipsisVerticalIcon,
  ExpandIcon,
  ExternalLinkIcon,
  EyeIcon,
  EyeOffIcon,
  FilterIcon,
  FunnelIcon,
  GaugeIcon,
  GripVerticalIcon,
  GroupIcon,
  InboxIcon,
  InfoIcon,
  LandmarkIcon,
  LayoutDashboardIcon,
  LineChartIcon,
  Loader2Icon,
  LoaderCircleIcon,
  LogOutIcon,
  Maximize2Icon,
  MenuIcon,
  Minimize2Icon,
  MinusIcon,
  MoreHorizontalIcon,
  MoreVerticalIcon,
  OctagonXIcon,
  PaletteIcon,
  PanelLeftIcon,
  PanelsLeftRightIcon,
  PenBoxIcon,
  PenSquareIcon,
  PencilIcon,
  PieChartIcon,
  PinIcon,
  PlusIcon,
  RefreshCwIcon,
  ScatterChartIcon,
  SearchIcon,
  SettingsIcon,
  ShuffleIcon,
  SidebarIcon,
  SigmaIcon,
  SortAscIcon,
  SortDescIcon,
  SparklesIcon,
  SquarePenIcon,
  StarsIcon,
  SunIcon,
  SunMoonIcon,
  TableIcon,
  Trash2Icon,
  TrashIcon,
  TrendingDownIcon,
  TrendingUpIcon,
  TriangleAlertIcon,
  TriangleExclamationPointIcon,
  Undo2Icon,
  UploadIcon,
  UserIcon,
  UsersIcon,
  XCircleIcon,
  XIcon,
  XOctagonIcon,
} from "lucide-react";
export type { LucideProps as IconProps } from "lucide-react";

// Formatting, preferences, and API.
export {
  FormatError,
  createFormatter,
  defaultZone,
  maxDecimals,
  nullText,
  outOfRangeText,
  undefinedText,
  type Abbreviation,
  type Format,
  type FormatErrorReason,
  type Formatter,
  type Negative,
  type SuffixStyle,
  type TimePrecision,
} from "./format/format.ts";
export {
  amountSuffixes,
  parSuffixes,
  parseAmount,
  rateSuffixes,
  type ParseResult,
  type Suffixes,
} from "./format/parse.ts";
export {
  appDefaults,
  applyPreferences,
  declaredDefaults,
  defaultPreferences,
  defaultPreferencesAttribute,
  followPreferences,
  headScript,
  parsePreferences,
  preferencesCookie,
  readPreferences,
  resolveMode,
  serializePreferences,
  themeChangeEvent,
  writePreferences,
  type CookieOptions,
  type Density,
  type ModePreference,
  type Motion,
  type Preferences,
  type PreferencesRoot,
  type ResolvedMode,
  type ThemeName,
} from "./theme/preferences.ts";
export { cn, type ClassValue } from "./components/cn.ts";
export { themeNames } from "./theme/theme-names.ts";
export {
  ApiError,
  apiFetch,
  apiPrefix,
  arrowResponse,
  arrowStream,
  isApiError,
  setTokenSource,
  type AnyProblem,
  type ApiRequestInit,
  type ApiResponse,
  type ErrorType,
  type TokenRenewal,
  type TokenSource,
} from "./api/fetch.ts";
export {
  errorsOnFields,
  submitErrors,
  submitTo,
  type FormFields,
  type SubmitErrors,
  type SubmitToOptions,
  type SubmittedForm,
} from "./api/form-errors.ts";
export { httpStatus, type HttpStatus } from "./api/http-status.ts";
export { isNetworkError, NetworkError } from "./api/network-error.ts";
export {
  fieldErrorSchema,
  fieldErrors,
  fieldName,
  pointerPath,
  problemSchema,
  validationProblemSchema,
  type FieldError as ProblemFieldError,
  type Problem,
  type ValidationProblem,
} from "./api/problem.ts";

// App shell & session.
export {
  ErrorAlert,
  type ErrorAlertAction,
  type ErrorAlertProps,
} from "./components/error-alert.tsx";
export { BasisApp, type BasisAppProps } from "./shell/basis-app.tsx";
export {
  describeError,
  type DescribeErrorOptions,
  type ErrorDescription,
  type FieldProblem,
} from "./shell/describe-error.ts";
export { createQueryClient } from "./shell/query-client.ts";
export { useSession, useUser, type Session } from "./shell/session.ts";
export { sessionChangeEvent, type SessionChangeDetail } from "./shell/session-state.ts";
export { SessionEndedError } from "./shell/session-ended.ts";
export {
  defaultClaims,
  windowsSignIn,
  type WindowsClaims,
  type WindowsSignInOptions,
} from "./shell/windows-sign-in.ts";
export { toastError } from "./shell/toast-error.tsx";
export {
  anonymousSignIn,
  fakeSignIn,
  fakeUser,
  type FakeUser,
  type FakeSignInOptions,
  type SignIn,
  type User,
} from "./shell/sign-in.ts";
export {
  consoleTelemetry,
  useTelemetry,
  type Telemetry,
  type TelemetryAttributes,
} from "./shell/telemetry.ts";
