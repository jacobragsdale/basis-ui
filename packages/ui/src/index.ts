/* @basis/ui's entry point. It names every export rather than using `export *`: `oxc/no-barrel-file` fails a file whose
 * `export *` lines load more than 100 modules, and Base UI's Select alone loads more than 180. */

// Forms and inputs. Each family's agent edits only its family's block, so families built at once do not collide.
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
export { Slider } from "./components/slider.tsx";
export type { SliderProps } from "./components/slider.tsx";
export { Switch } from "./components/switch.tsx";
export { Textarea } from "./components/textarea.tsx";
export { Toggle } from "./components/toggle.tsx";
export { Toolbar, ToolbarButton, ToolbarGroup, ToolbarSeparator } from "./components/toolbar.tsx";
export { ToggleGroup, ToggleGroupItem } from "./components/toggle-group.tsx";
export type { ToggleGroupItemProps, ToggleGroupProps } from "./components/toggle-group.tsx";

// Overlays and menus.
/* oxlint-disable eslint/max-lines -- this file names every export, one a line as Oxfmt prints them, since
 * `oxc/no-barrel-file` forbids `export *`, and with each family's components it passes 300 lines. The directive sits in
 * this family's block because each family edits only its own; it holds to the end of the file. */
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
} from "./components/context-menu.tsx";
export type {
  ContextMenuRadioGroupProps,
  ContextMenuRadioItemProps,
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
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerOverlay,
  DrawerPortal,
  DrawerSwipeHandle,
  DrawerTitle,
  DrawerTrigger,
} from "./components/drawer.tsx";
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
  Menubar,
  MenubarCheckboxItem,
  MenubarContent,
  MenubarGroup,
  MenubarItem,
  MenubarLabel,
  MenubarMenu,
  MenubarPortal,
  MenubarRadioGroup,
  MenubarRadioItem,
  MenubarSeparator,
  MenubarShortcut,
  MenubarSub,
  MenubarSubContent,
  MenubarSubTrigger,
  MenubarTrigger,
} from "./components/menubar.tsx";
export type { MenubarRadioGroupProps, MenubarRadioItemProps } from "./components/menubar.tsx";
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
export { HelpTooltip, type HelpTooltipProps } from "./components/help-tooltip.tsx";
export { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "./components/tooltip.tsx";

// Navigation and layout.
export {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "./components/accordion.tsx";
export { AspectRatio } from "./components/aspect-ratio.tsx";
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
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemFooter,
  ItemGroup,
  ItemHeader,
  ItemMedia,
  ItemSeparator,
  ItemTitle,
} from "./components/item.tsx";
export {
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuIndicator,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuPositioner,
  NavigationMenuTrigger,
} from "./components/navigation-menu.tsx";
export {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "./components/pagination.tsx";
export { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "./components/resizable.tsx";
export type { ResizableLayout, ResizeOn } from "./components/resizable-layout.ts";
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
export { Tabs, TabsContent, TabsList, TabsTrigger } from "./components/tabs.tsx";
export type { TabsContentProps, TabsProps, TabsTriggerProps } from "./components/tabs.tsx";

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

// Numbers and dates: the firm's own components, which show and take values by parallax's rules.
export { AmountInput } from "./components/amount-input.tsx";
export { amountSchema, type AmountBounds } from "./components/amount-schema.ts";
export { AsOfDatePicker, type AsOfDatePickerProps } from "./components/as-of-date-picker.tsx";
export { DatePicker, type DatePickerProps } from "./components/date-picker.tsx";
export { MonthPicker, type MonthPickerProps } from "./components/month-picker.tsx";
export { NumberField, type NumberFieldProps } from "./components/number-field.tsx";
export {
  Price32Input,
  type Price32Held,
  type Price32InputProps,
} from "./components/price-32-input.tsx";
export { price32Schema } from "./components/price-32-schema.ts";
export { TimeInput, type TimeInputProps } from "./components/time-input.tsx";
export { Tree, type TreeProps } from "./components/tree.tsx";
export { TreeSelect, type TreeSelectProps } from "./components/tree-select.tsx";
export type { TreeNode } from "./components/tree-model.ts";
export {
  MultiSelect,
  type MultiSelectOption,
  type MultiSelectProps,
} from "./components/multi-select.tsx";
export { DateRangePicker } from "./components/date-range-picker.tsx";
export {
  dateRangePresets,
  rangeForPreset,
  type DateRangePreset,
} from "./components/date-range-presets.ts";
export { defaultAsOfDate, type AsOfOptions } from "./components/date-picking.ts";
export { DateTime } from "./components/date-time.tsx";
export type { DateTimePart, DateTimeValue } from "./components/date-time-text.ts";
export { Bps, Money, Num, Pct, Price32 } from "./components/num.tsx";
export { Formatted } from "./components/formatted.tsx";
// The shell's parts: the layout of an app's pages, built from its route tree.
export { AppShell, type AppShellProps } from "./components/app-shell.tsx";
export { AppSidebar, type AppSidebarProps } from "./components/app-sidebar.tsx";
export { CommandPalette, type PaletteCommand } from "./components/command-palette.tsx";
export { usePageCommands } from "./components/command-palette-context.ts";
export { EnvironmentBanner } from "./components/environment-banner.tsx";
export { Page, type PageProps } from "./components/page.tsx";
export { RouteBreadcrumbs } from "./components/route-breadcrumbs.tsx";
export { useRouteEntries, type RouteEntry } from "./components/route-entries.ts";
export { ShortcutProvider, ShortcutScope } from "./components/shortcuts.tsx";
export { useShortcut, type Shortcut } from "./components/shortcuts-context.ts";
export { UserMenu } from "./components/user-menu.tsx";
export {
  displayFormatMetadata,
  displayFormatSchema,
  readDisplayFormat,
  type DisplayFormat,
} from "./format/display-format.ts";
export {
  numberText,
  type NumberFormat,
  type NumberTextFormat,
  type NumericValue,
} from "./components/num-text.ts";

// Data: the firm's own components for small tables, boards of cards, filtering them, searching for an entity, and
// importing a CSV file.
export {
  Board,
  type BoardColumn,
  type BoardLane,
  type BoardMove,
  type BoardProps,
} from "./components/board.tsx";
export type { BoardItem } from "./components/board-model.ts";
export { DataTable, type DataTableProps } from "./components/data-table.tsx";
export type { DataTableServerPages } from "./components/data-table-props.ts";
export type {
  DataTableColumn,
  DataTableNumericColumn,
  DataTableRowAction,
  DataTableSort,
  DataTableTextColumn,
} from "./components/data-table-columns.ts";
export type { DataTableStateProps } from "./components/data-table-control.ts";
export { EntityPicker } from "./components/entity-picker.tsx";
export type {
  EntityPickerProps,
  MultipleEntityPickerProps,
  SingleEntityPickerProps,
} from "./components/entity-picker-props.ts";
export type { EntitySearch } from "./components/entity-search.ts";
export {
  SecurityPicker,
  type SecurityPickerProps,
  type SecuritySearch,
} from "./components/security-picker.tsx";
export type {
  SecurityIdentifier,
  SecurityIdentifierKind,
  SecurityIdentifierOf,
} from "./securities/security-identifier.ts";
export { FileImport, type FileImportProps } from "./components/file-import.tsx";
export type { ImportHeaders, ImportSchema } from "./components/file-import-rows.ts";
export { FilterBar, type FilterBarProps } from "./components/filter-bar.tsx";
export {
  FormAmountField,
  FormDateField,
  FormTextareaField,
  FormTextField,
} from "./components/form-fields.tsx";
export type {
  FormAmountFieldProps,
  FormDateFieldProps,
  FormTextareaFieldProps,
  FormTextFieldProps,
} from "./components/form-fields.tsx";
export { FormCheckboxField, FormSelectField } from "./components/form-choice-fields.tsx";
export type { FormSelectFieldProps, FormSelectOption } from "./components/form-choice-fields.tsx";
export { FormSecurityField } from "./components/form-security-field.tsx";
export type { FormSecurityFieldProps } from "./components/form-security-field.tsx";
export {
  FormMultiSelectField,
  FormRadioField,
  FormSwitchField,
  type FormMultiSelectFieldProps,
  type FormRadioFieldProps,
  type FormSwitchFieldProps,
} from "./components/form-option-fields.tsx";
export {
  FormDateRangeField,
  FormMonthField,
  FormTimeField,
  type DateRangeText,
  type FormDateRangeFieldProps,
  type FormMonthFieldProps,
  type FormTimeFieldProps,
} from "./components/form-period-fields.tsx";
export { FormPrice32Field, type FormPrice32FieldProps } from "./components/form-price-field.tsx";
export { FormEntityField, type FormEntityFieldProps } from "./components/form-entity-field.tsx";
export type { EntityFind } from "./components/form-entity-held.ts";
export type { FieldBinding, FormFieldApi, FormFieldProps } from "./components/form-field-parts.ts";
export {
  FormErrorSummary,
  type FormErrorSummaryProps,
  type SummaryFieldError,
} from "./components/form-error-summary.tsx";
export { focusFirstInvalidField } from "./components/form-focus.ts";
export {
  useFormDraft,
  type FormDraftOptions,
  type FormDraftState,
} from "./components/use-form-draft.ts";
export {
  UnsavedChangesGuard,
  type UnsavedChangesGuardProps,
} from "./components/unsaved-changes-guard.tsx";
export {
  TypedConfirmDialog,
  type TypedConfirmDialogProps,
} from "./components/typed-confirm-dialog.tsx";
export { SavedViews, type SavedViewsProps } from "./components/saved-views.tsx";
export {
  apiViewStore,
  browserViewStore,
  type ApiViewCalls,
  type ApiViewStoreOptions,
  type BrowserViewStoreOptions,
  type ParseViewState,
  type SavedView,
  type SavedViewList,
  type SavedViewStore,
} from "./components/saved-views-store.ts";
export {
  defineFilters,
  type AnyFilterValue,
  type ChoiceFilter,
  type DateRangeFilter,
  type DateRangeFilterValue,
  type FilterDefinition,
  type FilterDefinitions,
  type FilterOption,
  type FilterValue,
  type FilterValues,
  type MultiChoiceFilter,
  type NumberRangeFilter,
  type NumberRangeFilterValue,
  type TextFilter,
} from "./components/filter-definitions.ts";
export {
  filterRows,
  type FilterCell,
  type FilterCellOf,
  type FilterFields,
  type FilterRowsOptions,
} from "./components/filter-rows.ts";
export { filterSearchSchema, type FilterSearchSchema } from "./components/filter-search.ts";
export { useFilters, type FilterState, type FilterWrite } from "./components/filter-state.ts";
export {
  pageSearchSchema,
  usePageSearch,
  type PageSearch,
  type PageSearchOptions,
  type PageSearchSchema,
} from "./components/pagination-search.ts";

export type { CssVariable } from "./components/css-variables.ts";

/* The icons, copied from lucide-react 1.70.0: each under every name lucide-react gives it with the `Icon` suffix, its
 * current name first and then its older aliases, so what an agent knows of lucide carries over. */
export { ArrowDownIcon } from "./vendor/lucide/arrow-down.tsx";
export {
  ArrowDownWideNarrowIcon,
  ArrowDownWideNarrowIcon as SortDescIcon,
} from "./vendor/lucide/arrow-down-wide-narrow.tsx";
export { ArrowLeftIcon } from "./vendor/lucide/arrow-left.tsx";
export { ArrowRightIcon } from "./vendor/lucide/arrow-right.tsx";
export { ArrowUpIcon } from "./vendor/lucide/arrow-up.tsx";
export { ArrowUpDownIcon } from "./vendor/lucide/arrow-up-down.tsx";
export {
  ArrowUpNarrowWideIcon,
  ArrowUpNarrowWideIcon as SortAscIcon,
} from "./vendor/lucide/arrow-up-narrow-wide.tsx";
export { ArrowUpRightIcon } from "./vendor/lucide/arrow-up-right.tsx";
export { CalendarIcon } from "./vendor/lucide/calendar.tsx";
export {
  ChartCandlestickIcon,
  ChartCandlestickIcon as CandlestickChartIcon,
} from "./vendor/lucide/chart-candlestick.tsx";
export {
  ChartColumnIcon,
  ChartColumnIcon as BarChart3Icon,
} from "./vendor/lucide/chart-column.tsx";
export { ChartLineIcon, ChartLineIcon as LineChartIcon } from "./vendor/lucide/chart-line.tsx";
export { ChartPieIcon, ChartPieIcon as PieChartIcon } from "./vendor/lucide/chart-pie.tsx";
export {
  ChartScatterIcon,
  ChartScatterIcon as ScatterChartIcon,
} from "./vendor/lucide/chart-scatter.tsx";
export { CheckIcon } from "./vendor/lucide/check.tsx";
export { ChevronDownIcon } from "./vendor/lucide/chevron-down.tsx";
export { ChevronLeftIcon } from "./vendor/lucide/chevron-left.tsx";
export { ChevronRightIcon } from "./vendor/lucide/chevron-right.tsx";
export { ChevronUpIcon } from "./vendor/lucide/chevron-up.tsx";
export { ChevronsLeftIcon } from "./vendor/lucide/chevrons-left.tsx";
export { ChevronsRightIcon } from "./vendor/lucide/chevrons-right.tsx";
export { ChevronsDownUpIcon } from "./vendor/lucide/chevrons-down-up.tsx";
export { ChevronsUpDownIcon } from "./vendor/lucide/chevrons-up-down.tsx";
export { CircleIcon } from "./vendor/lucide/circle.tsx";
export {
  CircleCheckIcon,
  CircleCheckIcon as CheckCircle2Icon,
} from "./vendor/lucide/circle-check.tsx";
export {
  CircleCheckBigIcon,
  CircleCheckBigIcon as CheckCircleIcon,
} from "./vendor/lucide/circle-check-big.tsx";
export {
  CircleExclamationPointIcon,
  CircleExclamationPointIcon as AlertCircleIcon,
  CircleExclamationPointIcon as CircleAlertIcon,
} from "./vendor/lucide/circle-exclamation-point.tsx";
export { CircleXIcon, CircleXIcon as XCircleIcon } from "./vendor/lucide/circle-x.tsx";
export { ClockIcon } from "./vendor/lucide/clock.tsx";
export { Columns3Icon, Columns3Icon as PanelsLeftRightIcon } from "./vendor/lucide/columns-3.tsx";
export { CopyIcon } from "./vendor/lucide/copy.tsx";
export { DownloadIcon } from "./vendor/lucide/download.tsx";
export { EllipsisIcon, EllipsisIcon as MoreHorizontalIcon } from "./vendor/lucide/ellipsis.tsx";
export {
  EllipsisVerticalIcon,
  EllipsisVerticalIcon as MoreVerticalIcon,
} from "./vendor/lucide/ellipsis-vertical.tsx";
export { ExternalLinkIcon } from "./vendor/lucide/external-link.tsx";
export { EyeIcon } from "./vendor/lucide/eye.tsx";
export { EyeOffIcon } from "./vendor/lucide/eye-off.tsx";
export { FunnelIcon, FunnelIcon as FilterIcon } from "./vendor/lucide/funnel.tsx";
export { GaugeIcon } from "./vendor/lucide/gauge.tsx";
export { GripVerticalIcon } from "./vendor/lucide/grip-vertical.tsx";
export { GroupIcon } from "./vendor/lucide/group.tsx";
export { InboxIcon } from "./vendor/lucide/inbox.tsx";
export { InfoIcon } from "./vendor/lucide/info.tsx";
export { LayoutDashboardIcon } from "./vendor/lucide/layout-dashboard.tsx";
export {
  LoaderCircleIcon,
  LoaderCircleIcon as Loader2Icon,
} from "./vendor/lucide/loader-circle.tsx";
export { LogOutIcon } from "./vendor/lucide/log-out.tsx";
export { Maximize2Icon } from "./vendor/lucide/maximize-2.tsx";
export { MenuIcon } from "./vendor/lucide/menu.tsx";
export { Minimize2Icon } from "./vendor/lucide/minimize-2.tsx";
export { MinusIcon } from "./vendor/lucide/minus.tsx";
export { OctagonXIcon, OctagonXIcon as XOctagonIcon } from "./vendor/lucide/octagon-x.tsx";
export { PaletteIcon } from "./vendor/lucide/palette.tsx";
export { PanelLeftIcon, PanelLeftIcon as SidebarIcon } from "./vendor/lucide/panel-left.tsx";
export { PencilIcon } from "./vendor/lucide/pencil.tsx";
export { PinIcon } from "./vendor/lucide/pin.tsx";
export { PlusIcon } from "./vendor/lucide/plus.tsx";
export { RefreshCwIcon } from "./vendor/lucide/refresh-cw.tsx";
export { SearchIcon } from "./vendor/lucide/search.tsx";
export { SettingsIcon } from "./vendor/lucide/settings.tsx";
export { SigmaIcon } from "./vendor/lucide/sigma.tsx";
export {
  SquarePenIcon,
  SquarePenIcon as EditIcon,
  SquarePenIcon as PenBoxIcon,
  SquarePenIcon as PenSquareIcon,
} from "./vendor/lucide/square-pen.tsx";
export { SunMoonIcon } from "./vendor/lucide/sun-moon.tsx";
export { SunIcon } from "./vendor/lucide/sun.tsx";
export { TableIcon } from "./vendor/lucide/table.tsx";
export { TrashIcon, TrashIcon as Trash2Icon } from "./vendor/lucide/trash.tsx";
export { TrendingDownIcon } from "./vendor/lucide/trending-down.tsx";
export { TrendingUpIcon } from "./vendor/lucide/trending-up.tsx";
export {
  TriangleExclamationPointIcon,
  TriangleExclamationPointIcon as AlertTriangleIcon,
  TriangleExclamationPointIcon as TriangleAlertIcon,
} from "./vendor/lucide/triangle-exclamation-point.tsx";
export { UploadIcon } from "./vendor/lucide/upload.tsx";
export { UserIcon } from "./vendor/lucide/user.tsx";
export { UsersIcon } from "./vendor/lucide/users.tsx";
export { HeartIcon } from "./vendor/lucide/heart.tsx";
export { ShuffleIcon } from "./vendor/lucide/shuffle.tsx";
export { DicesIcon } from "./vendor/lucide/dices.tsx";
export { ImageIcon } from "./vendor/lucide/image.tsx";
export { ImagesIcon } from "./vendor/lucide/images.tsx";
export { ExpandIcon } from "./vendor/lucide/expand.tsx";
export { ThumbsDownIcon } from "./vendor/lucide/thumbs-down.tsx";
export { SparklesIcon, SparklesIcon as StarsIcon } from "./vendor/lucide/sparkles.tsx";
export { CompassIcon } from "./vendor/lucide/compass.tsx";
export { LandmarkIcon } from "./vendor/lucide/landmark.tsx";
export { Undo2Icon } from "./vendor/lucide/undo-2.tsx";
export { HeartFilledIcon } from "./vendor/lucide/heart-filled.tsx";
export { XIcon } from "./vendor/lucide/x.tsx";
export type { IconProps } from "./vendor/lucide/icon.tsx";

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
export { tokenNames } from "./theme/tokens.ts";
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

// Small charts and query states: what is too small to load parallax for, and every state of a query's data.
export { CellBar, type CellBarProps } from "./components/cell-bar.tsx";
export { QueryState, type QueryLike, type QueryStateProps } from "./components/query-state.tsx";
export {
  useLivePolling,
  type LivePollingInteractionProps,
  type LivePollingOptions,
  type LivePollingState,
} from "./components/use-live-polling.ts";
export { Sparkline, type SparklineProps } from "./components/sparkline.tsx";
export { HeatCell, type HeatCellProps } from "./components/heat-cell.tsx";
export type { HeatDomain } from "./components/heat.ts";
export {
  DescriptionList,
  type DescriptionItem,
  type DescriptionListProps,
} from "./components/description-list.tsx";
export {
  StatCard,
  type StatCardProps,
  type StatChange,
  type StatComparison,
} from "./components/stat-card.tsx";
export type { SparkValue } from "./components/sparkline-geometry.ts";

// Workbench: the firm's own parts for a dense page of records, its sections' headings, a strip of figures, a list
// beside its selected record, a status as a dot, a value copied, and what happened to a record.
export { AuditDiff, type AuditChange, type AuditDiffProps } from "./components/audit-diff.tsx";
export { CopyButton, type CopyButtonProps } from "./components/copy-button.tsx";
export {
  MakerCheckerBanner,
  type ApprovalStatus,
  type MakerCheckerBannerProps,
} from "./components/maker-checker-banner.tsx";
export {
  useInstrumentChannel,
  type InstrumentChannelOptions,
  type InstrumentChannelState,
} from "./components/use-instrument-channel.ts";
export {
  MasterDetail,
  MasterDetailItem,
  MasterDetailList,
  type MasterDetailItemProps,
  type MasterDetailListProps,
  type MasterDetailProps,
} from "./components/master-detail.tsx";
export {
  masterDetailSearchSchema,
  useMasterDetailSelection,
  type MasterDetailSelection,
  type SelectionWrite,
} from "./components/master-detail-selection.ts";
export {
  MarketStatusBadge,
  type MarketCalendar,
  type MarketStatusBadgeProps,
} from "./components/market-status-badge.tsx";
export { MetricStrip, type Metric, type MetricStripProps } from "./components/metric-strip.tsx";
export { SectionHeader, type SectionHeaderProps } from "./components/section-header.tsx";
export { StatusDot, type StatusDotProps } from "./components/status-dot.tsx";
export {
  Timeline,
  type TimelineEvent,
  type TimelineProps,
  type TimelineStatus,
} from "./components/timeline.tsx";

// The app shell: its providers, the sign-in adapter and its fake, telemetry, and how errors are shown.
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
export type {
  AccordionProps,
  AccordionContentProps,
  AccordionItemProps,
  AccordionTriggerProps,
  AlertProps,
  AlertActionProps,
  AlertDescriptionProps,
  AlertDialogProps,
  AlertDialogActionProps,
  AlertDialogCancelProps,
  AlertDialogContentProps,
  AlertDialogDescriptionProps,
  AlertDialogFooterProps,
  AlertDialogHeaderProps,
  AlertDialogMediaProps,
  AlertDialogOverlayProps,
  AlertDialogPortalProps,
  AlertDialogTitleProps,
  AlertDialogTriggerProps,
  AlertTitleProps,
  AmountInputProps,
  AspectRatioProps,
  AvatarProps,
  AvatarBadgeProps,
  AvatarFallbackProps,
  AvatarGroupProps,
  AvatarGroupCountProps,
  AvatarImageProps,
  BadgeProps,
  BpsProps,
  BreadcrumbProps,
  BreadcrumbEllipsisProps,
  BreadcrumbItemProps,
  BreadcrumbLinkProps,
  BreadcrumbListProps,
  BreadcrumbPageProps,
  BreadcrumbSeparatorProps,
  ButtonProps,
  ButtonGroupProps,
  ButtonGroupSeparatorProps,
  ButtonGroupTextProps,
  ButtonLinkProps,
  CardProps,
  CardActionProps,
  CardContentProps,
  CardDescriptionProps,
  CardFooterProps,
  CardHeaderProps,
  CardTitleProps,
  CheckboxProps,
  CollapsibleProps,
  CollapsibleContentProps,
  CollapsibleTriggerProps,
  ComboboxProps,
  ComboboxChipProps,
  ComboboxChipsProps,
  ComboboxChipsInputProps,
  ComboboxCollectionProps,
  ComboboxContentProps,
  ComboboxEmptyProps,
  ComboboxGroupProps,
  ComboboxInputProps,
  ComboboxItemProps,
  ComboboxLabelProps,
  ComboboxListProps,
  ComboboxSeparatorProps,
  ComboboxTriggerProps,
  ComboboxValueProps,
  CommandProps,
  CommandDialogProps,
} from "./props/a-to-c.ts";
export type {
  CommandEmptyProps,
  CommandGroupProps,
  CommandInputProps,
  CommandItemProps,
  CommandListProps,
  CommandPaletteProps,
  CommandSeparatorProps,
  CommandShortcutProps,
  ContextMenuProps,
  ContextMenuCheckboxItemProps,
  ContextMenuContentProps,
  ContextMenuGroupProps,
  ContextMenuItemProps,
  ContextMenuLabelProps,
  ContextMenuPortalProps,
  ContextMenuSeparatorProps,
  ContextMenuShortcutProps,
  ContextMenuSubProps,
  ContextMenuSubContentProps,
  ContextMenuSubTriggerProps,
  ContextMenuTriggerProps,
  DateRangePickerProps,
  DateTimeProps,
  DialogProps,
  DialogCloseProps,
  DialogContentProps,
  DialogDescriptionProps,
  DialogFooterProps,
  DialogHeaderProps,
  DialogOverlayProps,
  DialogPortalProps,
  DialogTitleProps,
  DialogTriggerProps,
  DrawerProps,
  DrawerCloseProps,
  DrawerContentProps,
  DrawerDescriptionProps,
  DrawerFooterProps,
  DrawerHeaderProps,
  DrawerOverlayProps,
  DrawerPortalProps,
  DrawerSwipeHandleProps,
  DrawerTitleProps,
  DrawerTriggerProps,
  DropdownMenuProps,
  DropdownMenuCheckboxItemProps,
  DropdownMenuContentProps,
  DropdownMenuGroupProps,
  DropdownMenuItemProps,
  DropdownMenuLabelProps,
  DropdownMenuPortalProps,
  DropdownMenuSeparatorProps,
  DropdownMenuShortcutProps,
  DropdownMenuSubProps,
  DropdownMenuSubContentProps,
  DropdownMenuSubTriggerProps,
  DropdownMenuTriggerProps,
  EmptyProps,
  EmptyContentProps,
  EmptyDescriptionProps,
  EmptyHeaderProps,
  EmptyMediaProps,
  EmptyTitleProps,
  EnvironmentBannerProps,
  FieldProps,
  FieldContentProps,
} from "./props/c-to-f.ts";
export type {
  FieldDescriptionProps,
  FieldErrorProps,
  FieldGroupProps,
  FieldLabelProps,
  FieldLegendProps,
  FieldSeparatorProps,
  FieldSetProps,
  FieldTitleProps,
  FormattedProps,
  FormCheckboxFieldProps,
  HoverCardProps,
  HoverCardContentProps,
  HoverCardTriggerProps,
  InputProps,
  InputGroupProps,
  InputGroupAddonProps,
  InputGroupButtonProps,
  InputGroupInputProps,
  InputGroupTextProps,
  InputGroupTextareaProps,
  ItemProps,
  ItemActionsProps,
  ItemContentProps,
  ItemDescriptionProps,
  ItemFooterProps,
  ItemGroupProps,
  ItemHeaderProps,
  ItemMediaProps,
  ItemSeparatorProps,
  ItemTitleProps,
  KbdProps,
  KbdGroupProps,
  LabelProps,
  MenubarProps,
  MenubarCheckboxItemProps,
  MenubarContentProps,
  MenubarGroupProps,
  MenubarItemProps,
  MenubarLabelProps,
  MenubarMenuProps,
  MenubarPortalProps,
  MenubarSeparatorProps,
  MenubarShortcutProps,
  MenubarSubProps,
  MenubarSubContentProps,
  MenubarSubTriggerProps,
  MenubarTriggerProps,
  MoneyProps,
  NativeSelectProps,
  NativeSelectOptGroupProps,
  NativeSelectOptionProps,
  NavigationMenuProps,
  NavigationMenuContentProps,
  NavigationMenuIndicatorProps,
  NavigationMenuItemProps,
  NavigationMenuLinkProps,
  NavigationMenuListProps,
  NavigationMenuPositionerProps,
  NavigationMenuTriggerProps,
  NumProps,
  PaginationProps,
  PaginationContentProps,
  PaginationEllipsisProps,
  PaginationItemProps,
} from "./props/f-to-p.ts";
export type {
  PaginationLinkProps,
  PaginationNextProps,
  PaginationPreviousProps,
  PctProps,
  PopoverProps,
  PopoverContentProps,
  PopoverDescriptionProps,
  PopoverHeaderProps,
  PopoverTitleProps,
  PopoverTriggerProps,
  Price32Props,
  ProgressProps,
  ProgressIndicatorProps,
  ProgressLabelProps,
  ProgressTrackProps,
  ProgressValueProps,
  ResizableHandleProps,
  ResizablePanelProps,
  ResizablePanelGroupProps,
  RouteBreadcrumbsProps,
  ScrollAreaProps,
  ScrollBarProps,
  SelectProps,
  SelectContentProps,
  SelectGroupProps,
  SelectItemProps,
  SelectLabelProps,
  SelectScrollDownButtonProps,
  SelectScrollUpButtonProps,
  SelectSeparatorProps,
  SelectTriggerProps,
  SelectValueProps,
  SeparatorProps,
  SheetProps,
  SheetCloseProps,
  SheetContentProps,
  SheetDescriptionProps,
  SheetFooterProps,
  SheetHeaderProps,
  SheetTitleProps,
  SheetTriggerProps,
  ShortcutProviderProps,
  ShortcutScopeProps,
  SidebarProps,
  SidebarContentProps,
  SidebarFooterProps,
  SidebarGroupProps,
  SidebarGroupActionProps,
  SidebarGroupContentProps,
  SidebarGroupLabelProps,
  SidebarHeaderProps,
  SidebarInputProps,
  SidebarInsetProps,
  SidebarMenuProps,
  SidebarMenuActionProps,
  SidebarMenuBadgeProps,
  SidebarMenuButtonProps,
  SidebarMenuItemProps,
  SidebarMenuSkeletonProps,
  SidebarMenuSubProps,
  SidebarMenuSubButtonProps,
  SidebarMenuSubItemProps,
  SidebarProviderProps,
  SidebarRailProps,
  SidebarSeparatorProps,
  SidebarTriggerProps,
  SkeletonProps,
} from "./props/p-to-s.ts";
export type {
  SpinnerProps,
  SwitchProps,
  TableProps,
  TableBodyProps,
  TableCaptionProps,
  TableCellProps,
  TableFooterProps,
  TableHeadProps,
  TableHeaderProps,
  TableRowProps,
  TabsListProps,
  TextareaProps,
  TextLinkProps,
  ToastProps,
  ToastActionProps,
  ToastCloseProps,
  ToastContentProps,
  ToastDescriptionProps,
  ToasterProps,
  ToastPortalProps,
  ToastProviderProps,
  ToastTitleProps,
  ToastViewportProps,
  ToggleProps,
  ToolbarProps,
  ToolbarButtonProps,
  ToolbarGroupProps,
  ToolbarSeparatorProps,
  TooltipProps,
  TooltipContentProps,
  TooltipProviderProps,
  TooltipTriggerProps,
  TypographyEyebrowProps,
  TypographyH1Props,
  TypographyH2Props,
  TypographyH3Props,
  TypographyH4Props,
  TypographyInlineCodeProps,
  TypographyLeadProps,
  TypographyListProps,
  TypographyMutedProps,
  TypographyPProps,
  UserMenuProps,
} from "./props/s-to-u.ts";
