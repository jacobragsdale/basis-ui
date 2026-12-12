/* The scenes control-names.test.tsx renders the overlays, the navigation and the fields in, to find each control their
 * docs name: AlertDialog, Dialog, Sheet, Toaster, Pagination, Tabs, MultiSelect, Field and FormTextField. */

import { act, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogTitle,
  Dialog,
  DialogContent,
  DialogTitle,
  Field,
  FieldError,
  FieldLabel,
  FormTextField,
  Input,
  MultiSelect,
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
  Sheet,
  SheetContent,
  SheetTitle,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Toaster,
  toast,
} from "#index.ts";

import { ignore } from "./control-scenes-data.tsx";
import type { Scene } from "./control-scenes-data.tsx";

const otherScenes: Readonly<Record<string, readonly Scene[]>> = {
  AlertDialog: [
    {
      values: { action: "Cancel order", cancel: "Keep it", title: "Cancel the order?" },
      view: () => (
        <AlertDialog defaultOpen>
          <AlertDialogContent>
            <AlertDialogTitle>Cancel the order?</AlertDialogTitle>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction>Cancel order</AlertDialogAction>
          </AlertDialogContent>
        </AlertDialog>
      ),
    },
  ],
  Dialog: [
    {
      values: { title: "Edit position" },
      view: () => (
        <Dialog defaultOpen>
          <DialogContent>
            <DialogTitle>Edit position</DialogTitle>
          </DialogContent>
        </Dialog>
      ),
    },
  ],
  Field: [
    {
      values: { error: "Par must be more than zero.", label: "Par" },
      view: () => (
        <Field data-invalid>
          <FieldLabel htmlFor="par">Par</FieldLabel>
          <Input id="par" aria-invalid aria-describedby="par-error" />
          <FieldError id="par-error" errors={["Par must be more than zero."]} />
        </Field>
      ),
    },
  ],
  FormTextField: [
    {
      values: { error: "Not an ISIN.", label: "ISIN" },
      view: () => (
        <FormTextField
          label="ISIN"
          field={{
            handleBlur: ignore,
            handleChange: ignore,
            name: "isin",
            state: { meta: { errors: ["Not an ISIN."], isTouched: true }, value: "US" },
          }}
        />
      ),
    },
  ],
  MultiSelect: [
    {
      steps: async (user) => {
        await user.click(screen.getByRole("combobox", { name: "Books" }));
        await screen.findByRole("option", { name: "Select all" });
      },
      values: { label: "Books", optionLabel: "Rates book" },
      view: () => (
        <Field>
          <FieldLabel htmlFor="books">Books</FieldLabel>
          <MultiSelect
            id="books"
            options={[
              { label: "Rates book", value: "rates" },
              { label: "Credit book", value: "credit" },
            ]}
            value={[]}
            onValueChange={ignore}
          />
        </Field>
      ),
    },
  ],
  Pagination: [
    {
      values: { page: "2" },
      view: () => (
        <Pagination>
          <PaginationContent>
            <PaginationItem>
              <PaginationPrevious href="?page=1" />
            </PaginationItem>
            <PaginationItem>
              <PaginationLink href="?page=2" isActive>
                2
              </PaginationLink>
            </PaginationItem>
            <PaginationItem>
              <PaginationNext href="?page=3" />
            </PaginationItem>
          </PaginationContent>
        </Pagination>
      ),
    },
  ],
  Sheet: [
    {
      values: { title: "Trade details" },
      view: () => (
        <Sheet defaultOpen>
          <SheetContent>
            <SheetTitle>Trade details</SheetTitle>
          </SheetContent>
        </Sheet>
      ),
    },
  ],
  Tabs: [
    {
      values: { label: "Bond", tab: "Positions" },
      view: () => (
        <Tabs defaultValue="positions">
          <TabsList aria-label="Bond">
            <TabsTrigger value="positions">Positions</TabsTrigger>
            <TabsTrigger value="trades">Trades</TabsTrigger>
          </TabsList>
          <TabsContent value="positions">The positions.</TabsContent>
          <TabsContent value="trades">The trades.</TabsContent>
        </Tabs>
      ),
    },
  ],
  Toaster: [
    {
      steps: async () => {
        await act(async () => {
          toast.add({ priority: "high", type: "destructive", title: "Trade rejected" });
          await Promise.resolve();
        });
        await screen.findByRole("alert");
      },
      values: { title: "Trade rejected" },
      view: () => <Toaster />,
    },
    {
      steps: async () => {
        await act(async () => {
          toast.add({ actionProps: { children: "Undo" }, title: "Trade booked" });
          await Promise.resolve();
        });
        await screen.findByRole("dialog", { name: "Trade booked" });
        await userEvent.keyboard("{F6}");
      },
      values: { actionLabel: "Undo", title: "Trade booked" },
      view: () => <Toaster />,
    },
  ],
};

export { otherScenes };
