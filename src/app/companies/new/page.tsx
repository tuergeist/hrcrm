import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { createCompany } from "./actions";

const SOURCE_OPTIONS: { value: string; label: string }[] = [
  { value: "BA", label: "Bundesagentur für Arbeit" },
  { value: "KARRIERESEITE", label: "Karriereseite" },
  { value: "SONSTIGE", label: "Sonstige" },
];

export default function NewCompanyPage() {
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Neue Firma" />
      <form action={createCompany} className="flex flex-col gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Firma</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="name">Name</Label>
              <Input id="name" name="name" required />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="location">Ort</Label>
              <Input id="location" name="location" required />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="website">Website</Label>
              <Input id="website" name="website" type="url" />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="employeeCountEstimate">
                Mitarbeiter (geschätzt)
              </Label>
              <Input
                id="employeeCountEstimate"
                name="employeeCountEstimate"
                type="number"
                min={0}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="source">Quelle</Label>
              <Select name="source" defaultValue="SONSTIGE">
                <SelectTrigger id="source" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SOURCE_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <Label htmlFor="sourceNote">Notiz zur Quelle</Label>
              <Textarea id="sourceNote" name="sourceNote" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Vakanz</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <Label htmlFor="vacancyTitle">Titel</Label>
              <Input id="vacancyTitle" name="vacancyTitle" required />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="vacancyOnlineSince">Online seit</Label>
              <Input
                id="vacancyOnlineSince"
                name="vacancyOnlineSince"
                type="date"
                required
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="vacancyListingUrl">Link zur Anzeige</Label>
              <Input
                id="vacancyListingUrl"
                name="vacancyListingUrl"
                type="url"
                required
              />
            </div>
          </CardContent>
        </Card>

        <Button type="submit" className="self-start">
          Firma anlegen
        </Button>
      </form>
    </div>
  );
}
