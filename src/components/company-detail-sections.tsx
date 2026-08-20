import type { CompanyDetail } from "@/server/db/company";
import { STAGE_COLORS, STAGE_LABELS } from "@/lib/pipeline-stage";
import type { NextActionId } from "@/lib/next-action";
import { NextStepBanner, SectionHint } from "@/components/next-step-banner";
import { ConnectionRequestForm } from "@/components/connection-request-form";
import { cn } from "@/lib/utils";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  acceptConnectionRequest,
  addContact,
  closeCompanySequence,
  recordCompanyResponse,
  recordVideoView,
  reopenCompany,
  sendConnectionRequest,
  sendVideo,
  setActiveContactAction,
  setCompanyQualification,
  updateContact,
} from "@/app/companies/[id]/actions";

const CLOSURE_RESULT_OPTIONS: { value: string; label: string }[] = [
  { value: "TERMIN", label: "Termin vereinbart" },
  { value: "ABSAGE", label: "Absage" },
  { value: "KEINE_REAKTION", label: "Keine Reaktion" },
];

const EXCLUSION_REASON_OPTIONS: { value: string; label: string }[] = [
  { value: "EIGENES_RECRUITING", label: "Eigenes Recruiting" },
  { value: "KONZERN", label: "Konzern" },
  { value: "VERMITTLER_BEAUFTRAGT", label: "Personalvermittler beauftragt" },
  { value: "FUENF_PLUS_VAKANZEN", label: "5+ parallele Vakanzen" },
  { value: "SONSTIGES", label: "Sonstiges" },
];

const CHANNEL_OPTIONS: { value: string; label: string }[] = [
  { value: "LINKEDIN", label: "LinkedIn" },
  { value: "EMAIL", label: "E-Mail" },
];

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function formatDate(date: Date | string | null | undefined): string {
  if (!date) return "-";
  return new Date(date).toLocaleDateString("de-DE");
}

/**
 * Accent border/ring for the one section matching `getNextAction`'s result
 * (research.md §3, FR-004/FR-005) - every other section renders in its
 * default, non-highlighted state.
 */
function highlightCardClass(highlighted: boolean): string {
  return highlighted ? "border-primary ring-2 ring-primary/30" : "";
}

export function CompanySection({
  company,
  nextAction,
  highlighted = false,
}: {
  company: CompanyDetail;
  nextAction: NextActionId;
  highlighted?: boolean;
}) {
  return (
    <Card className={cn(highlightCardClass(highlighted))}>
      <CardHeader>
        <CardTitle>Firma</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-1 text-sm">
        {highlighted && <SectionHint nextAction={nextAction} />}
        <div className="font-medium">{company.name}</div>
        <div className="text-muted-foreground">{company.location}</div>
        {company.website && (
          <a
            href={company.website}
            target="_blank"
            rel="noopener noreferrer"
            className="text-primary underline-offset-4 hover:underline"
          >
            {company.website}
          </a>
        )}
        {company.employeeCountEstimate != null && (
          <div>Mitarbeiter (geschätzt): {company.employeeCountEstimate}</div>
        )}
        <div>Quelle: {company.source}</div>
        <div className="flex items-center gap-2">
          Qualifikation:
          {company.qualified === true && <Badge>qualifiziert</Badge>}
          {company.qualified === false && (
            <Badge variant="destructive">
              ausgeschlossen{company.exclusionReason ? ` (${company.exclusionReason})` : ""}
            </Badge>
          )}
          {company.qualified == null && <Badge variant="outline">offen</Badge>}
        </div>
        {company.exclusionReasonNote && (
          <div className="text-muted-foreground">{company.exclusionReasonNote}</div>
        )}

        <Separator className="my-2" />

        <details open={highlighted}>
          <summary className="cursor-pointer font-medium">
            Qualifikation bearbeiten
          </summary>
          <div className="mt-2 flex flex-col gap-2">
            <div className="flex w-fit items-start overflow-hidden rounded-md border">
              <form
                action={setCompanyQualification.bind(null, company.id)}
                className="contents"
              >
                <input type="hidden" name="qualified" value="OFFEN" />
                <Button
                  type="submit"
                  size="sm"
                  variant={company.qualified == null ? "default" : "ghost"}
                  className="rounded-none"
                >
                  Offen
                </Button>
              </form>
              <form
                action={setCompanyQualification.bind(null, company.id)}
                className="contents"
              >
                <input type="hidden" name="qualified" value="QUALIFIZIERT" />
                <Button
                  type="submit"
                  size="sm"
                  variant={company.qualified === true ? "default" : "ghost"}
                  className="rounded-none border-x"
                >
                  Qualifiziert
                </Button>
              </form>
              <details>
                <summary
                  className={cn(
                    buttonVariants({
                      size: "sm",
                      variant:
                        company.qualified === false ? "destructive" : "ghost",
                    }),
                    "cursor-pointer list-none rounded-none [&::-webkit-details-marker]:hidden",
                  )}
                >
                  Ausgeschlossen
                </summary>
                <form
                  action={setCompanyQualification.bind(null, company.id)}
                  className="mt-2 flex flex-col gap-2"
                >
                  <input type="hidden" name="qualified" value="AUSGESCHLOSSEN" />
                  <Label htmlFor="exclusionReason">Ausschlussgrund</Label>
                  <Select
                    name="exclusionReason"
                    defaultValue={company.exclusionReason ?? undefined}
                  >
                    <SelectTrigger id="exclusionReason" className="w-full">
                      <SelectValue placeholder="Grund wählen" />
                    </SelectTrigger>
                    <SelectContent>
                      {EXCLUSION_REASON_OPTIONS.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Textarea
                    name="exclusionReasonNote"
                    placeholder="Notiz zum Ausschlussgrund"
                    defaultValue={company.exclusionReasonNote ?? ""}
                  />
                  <Button
                    type="submit"
                    size="sm"
                    variant="destructive"
                    className="self-start"
                  >
                    Ausschließen
                  </Button>
                </form>
              </details>
            </div>
            <p className="text-xs text-muted-foreground">
              Ausgeschlossene Firmen verschwinden aus der aktiven
              Pipeline-Übersicht und der Startseite &quot;Heute&quot; -
              erreichbar bleiben sie hier über &quot;Offen&quot;.
            </p>
          </div>
        </details>
      </CardContent>
    </Card>
  );
}

export function VacancySection({ company }: { company: CompanyDetail }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Vakanzen</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-2 text-sm">
        {company.vacancies.length === 0 && (
          <div className="text-muted-foreground">keine Vakanz</div>
        )}
        {company.vacancies.map((v) => (
          <div key={v.id} className="flex flex-col">
            <a
              href={v.listingUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary underline-offset-4 hover:underline"
            >
              {v.title}
            </a>
            <span className="text-muted-foreground">
              online seit {formatDate(v.onlineSince)}
            </span>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

function ContactEditForm({
  companyId,
  contact,
}: {
  companyId: string;
  contact: CompanyDetail["contacts"][number];
}) {
  return (
    <form
      action={updateContact.bind(null, companyId, contact.id)}
      className="mt-2 flex flex-col gap-2"
    >
      <Label htmlFor={`name-${contact.id}`}>Name</Label>
      <Input id={`name-${contact.id}`} name="name" defaultValue={contact.name} required />
      <Label htmlFor={`position-${contact.id}`}>Position</Label>
      <Input
        id={`position-${contact.id}`}
        name="position"
        defaultValue={contact.position}
        required
      />
      <Label htmlFor={`linkedinUrl-${contact.id}`}>LinkedIn</Label>
      <Input
        id={`linkedinUrl-${contact.id}`}
        name="linkedinUrl"
        defaultValue={contact.linkedinUrl}
        required
      />
      <Label htmlFor={`email-${contact.id}`}>E-Mail</Label>
      <Input id={`email-${contact.id}`} name="email" defaultValue={contact.email ?? ""} />
      <Label htmlFor={`phone-${contact.id}`}>Telefon</Label>
      <Input id={`phone-${contact.id}`} name="phone" defaultValue={contact.phone ?? ""} />
      <Label className="flex items-center gap-2">
        <Checkbox
          name="isManagingDirector"
          defaultChecked={contact.isManagingDirector}
        />
        Geschäftsführer/in
      </Label>
      <Button type="submit" size="sm" className="self-start">
        Speichern
      </Button>
    </form>
  );
}

export function ContactSection({
  company,
  nextAction,
  highlighted = false,
}: {
  company: CompanyDetail;
  nextAction: NextActionId;
  highlighted?: boolean;
}) {
  return (
    <Card className={cn(highlightCardClass(highlighted))}>
      <CardHeader>
        <CardTitle>Kontakte</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        {highlighted && <SectionHint nextAction={nextAction} />}
        {company.contacts.length === 0 && (
          <div className="text-muted-foreground">kein Ansprechpartner</div>
        )}
        {company.contacts.map((c) => (
          <div key={c.id} className="flex flex-col gap-0.5 border-b pb-2 last:border-0 last:pb-0">
            <div className="flex items-center gap-2 font-medium">
              {c.name}
              {c.isActive && <Badge>aktiv</Badge>}
              {c.isManagingDirector && <Badge variant="secondary">GF</Badge>}
            </div>
            <div className="text-muted-foreground">{c.position}</div>
            <a
              href={c.linkedinUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary underline-offset-4 hover:underline"
            >
              {c.linkedinUrl}
            </a>
            {c.email && <div>{c.email}</div>}
            {c.phone && <div>{c.phone}</div>}

            <div className="mt-1 flex items-center gap-2">
              {!c.isActive && (
                <form action={setActiveContactAction.bind(null, company.id, c.id)}>
                  <Button type="submit" size="sm" variant="outline">
                    Als aktiv setzen
                  </Button>
                </form>
              )}
              <details>
                <summary className="cursor-pointer text-muted-foreground">
                  Bearbeiten
                </summary>
                <ContactEditForm companyId={company.id} contact={c} />
              </details>
            </div>
          </div>
        ))}

        <details open={highlighted}>
          <summary className="cursor-pointer font-medium">
            Kontakt hinzufügen
          </summary>
          <form
            action={addContact.bind(null, company.id)}
            className="mt-2 flex flex-col gap-2"
          >
            <Label htmlFor="new-name">Name</Label>
            <Input id="new-name" name="name" required />
            <Label htmlFor="new-position">Position</Label>
            <Input id="new-position" name="position" required />
            <Label htmlFor="new-linkedinUrl">LinkedIn</Label>
            <Input id="new-linkedinUrl" name="linkedinUrl" required />
            <Label htmlFor="new-email">E-Mail</Label>
            <Input id="new-email" name="email" />
            <Label htmlFor="new-phone">Telefon</Label>
            <Input id="new-phone" name="phone" />
            <Label className="flex items-center gap-2">
              <Checkbox name="isManagingDirector" />
              Geschäftsführer/in
            </Label>
            <Button type="submit" size="sm" className="self-start">
              Hinzufügen
            </Button>
          </form>
        </details>
      </CardContent>
    </Card>
  );
}

export function ConnectionRequestSection({
  company,
  nextAction,
  highlighted = false,
}: {
  company: CompanyDetail;
  nextAction: NextActionId;
  highlighted?: boolean;
}) {
  const { activeSequence } = company;
  if (!activeSequence) return null;

  const cr = activeSequence.connectionRequest;
  const activeContact = company.contacts.find((c) => c.isActive) ?? null;
  // The longest-running posting is the hook the workflow is built on
  // (readme.md §1: "Anzeige > 45 Tage"), so that's the one the draft cites.
  const oldestVacancy = [...company.vacancies].sort(
    (a, b) =>
      new Date(a.onlineSince).getTime() - new Date(b.onlineSince).getTime(),
  )[0];

  return (
    <Card className={cn(highlightCardClass(highlighted))}>
      <CardHeader>
        <CardTitle>Vernetzungsanfrage</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        {highlighted && <SectionHint nextAction={nextAction} />}
        {!cr && activeSequence.currentStage === "RECHERCHIERT" && (
          highlighted ? (
            <ConnectionRequestForm
              action={sendConnectionRequest.bind(
                null,
                company.id,
                activeSequence.id,
              )}
              todayIso={todayIso()}
              companyName={company.name}
              contactName={activeContact?.name ?? null}
              contactLinkedInUrl={activeContact?.linkedinUrl ?? null}
              vacancyTitle={oldestVacancy?.title ?? null}
              vacancyOnlineSince={
                oldestVacancy
                  ? new Date(oldestVacancy.onlineSince).toISOString()
                  : null
              }
            />
          ) : (
            <div className="text-muted-foreground">
              noch keine Anfrage gesendet
            </div>
          )
        )}

        {cr && (
          <div className="flex flex-col gap-1">
            <div>
              gesendet am {formatDate(cr.requestedAt)} ({cr.channel})
            </div>
            {cr.acceptedAt ? (
              <div>angenommen am {formatDate(cr.acceptedAt)}</div>
            ) : activeSequence.currentStage === "ANGEFRAGT" && highlighted ? (
              <form
                action={acceptConnectionRequest.bind(
                  null,
                  company.id,
                  activeSequence.id,
                )}
                className="flex flex-col gap-2"
              >
                <Label htmlFor="acceptedAt">Angenommen am</Label>
                <Input
                  id="acceptedAt"
                  name="acceptedAt"
                  type="date"
                  defaultValue={todayIso()}
                  required
                />
                <Button type="submit" size="sm" className="self-start">
                  Annahme erfassen
                </Button>
              </form>
            ) : (
              <div className="text-muted-foreground">noch nicht angenommen</div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function VideoSection({
  company,
  nextAction,
  highlighted = false,
}: {
  company: CompanyDetail;
  nextAction: NextActionId;
  highlighted?: boolean;
}) {
  const { activeSequence } = company;
  if (!activeSequence) return null;

  const video = activeSequence.videoEvent;
  // Gated on `highlighted` too (not just data presence) so a form this
  // section isn't currently prompting for doesn't render alongside a
  // different section's highlighted form (e.g. "Antwort erfassen" showing
  // up while the company is still at RECHERCHIERT/ANGEFRAGT, before a
  // video was ever sent).
  const canSendVideo =
    !video && activeSequence.currentStage === "VERNETZT" && highlighted;
  const canRecordResponse = !activeSequence.respondedAt && highlighted;

  return (
    <Card className={cn(highlightCardClass(highlighted))}>
      <CardHeader>
        <CardTitle>Video</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        {highlighted && <SectionHint nextAction={nextAction} />}
        {canSendVideo && (
          <form
            action={sendVideo.bind(null, company.id, activeSequence.id)}
            className="flex flex-col gap-2"
          >
            <Label htmlFor="hook">Hook</Label>
            <Input id="hook" name="hook" required />
            <Label htmlFor="loomUrl">Loom-Link</Label>
            <Input id="loomUrl" name="loomUrl" type="url" required />
            <Label htmlFor="sentAt">Gesendet am</Label>
            <Input
              id="sentAt"
              name="sentAt"
              type="date"
              defaultValue={todayIso()}
              required
            />
            <Label htmlFor="videoChannel">Kanal</Label>
            <Select name="channel" defaultValue="LINKEDIN">
              <SelectTrigger id="videoChannel" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CHANNEL_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button type="submit" size="sm" className="self-start">
              Video senden
            </Button>
          </form>
        )}

        {video && (
          <div className="flex flex-col gap-1">
            <div className="font-medium">{video.hook}</div>
            <a
              href={video.loomUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary underline-offset-4 hover:underline"
            >
              {video.loomUrl}
            </a>
            <div className="text-muted-foreground">
              gesendet am {formatDate(video.sentAt)} ({video.channel})
            </div>
            {video.viewed ? (
              <div className="text-muted-foreground">
                aufgerufen{" "}
                {video.viewDurationSeconds != null &&
                  `(${video.viewDurationSeconds}s)`}
              </div>
            ) : (
              <form
                action={recordVideoView.bind(
                  null,
                  company.id,
                  activeSequence.id,
                )}
                className="flex flex-col gap-2"
              >
                <Label htmlFor="viewDurationSeconds">
                  Wiedergabedauer (Sekunden)
                </Label>
                <Input
                  id="viewDurationSeconds"
                  name="viewDurationSeconds"
                  type="number"
                  min={0}
                  required
                />
                <Button type="submit" size="sm" className="self-start">
                  Aufruf erfassen
                </Button>
              </form>
            )}
          </div>
        )}

        {canRecordResponse && (
          <>
            <Separator />
            <form
              action={recordCompanyResponse.bind(
                null,
                company.id,
                activeSequence.id,
              )}
              className="flex flex-col gap-2"
            >
              <Label htmlFor="respondedAt">Antwort erhalten am</Label>
              <Input
                id="respondedAt"
                name="respondedAt"
                type="date"
                defaultValue={todayIso()}
                required
              />
              <Label htmlFor="responseChannel">Kanal</Label>
              <Select name="channel" defaultValue="LINKEDIN">
                <SelectTrigger id="responseChannel" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CHANNEL_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button type="submit" size="sm" className="self-start">
                Antwort erfassen
              </Button>
            </form>
          </>
        )}
      </CardContent>
    </Card>
  );
}

export function ClosureSection({
  company,
  nextAction,
  highlighted = false,
}: {
  company: CompanyDetail;
  nextAction: NextActionId;
  highlighted?: boolean;
}) {
  const { activeSequence } = company;

  if (!activeSequence) {
    return (
      <Card className={cn(highlightCardClass(highlighted))}>
        <CardHeader>
          <CardTitle>Abschluss</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 text-sm">
          {highlighted && <SectionHint nextAction={nextAction} />}
          <div className="text-muted-foreground">keine aktive Sequenz</div>
          <form action={reopenCompany.bind(null, company.id)}>
            <Button type="submit" size="sm" variant="outline">
              Erneut aufnehmen
            </Button>
          </form>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className={cn(highlightCardClass(highlighted))}>
      <CardHeader>
        <CardTitle>Abschluss</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        {highlighted && <SectionHint nextAction={nextAction} />}
        <details open={highlighted}>
          <summary className="cursor-pointer font-medium">
            Abschluss erfassen
          </summary>
          <form
            action={closeCompanySequence.bind(
              null,
              company.id,
              activeSequence.id,
            )}
            className="mt-2 flex flex-col gap-2"
          >
            <Label htmlFor="result">Ergebnis</Label>
            <Select name="result" defaultValue="KEINE_REAKTION">
              <SelectTrigger id="result" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CLOSURE_RESULT_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Label htmlFor="closedAt">Datum</Label>
            <Input
              id="closedAt"
              name="closedAt"
              type="date"
              defaultValue={todayIso()}
              required
            />
            <Label htmlFor="appointmentScheduledAt">
              Termin am (nur bei Ergebnis &quot;Termin vereinbart&quot;)
            </Label>
            <Input
              id="appointmentScheduledAt"
              name="appointmentScheduledAt"
              type="date"
              defaultValue={todayIso()}
            />
            <Button type="submit" size="sm" className="self-start">
              Abschließen
            </Button>
          </form>
        </details>
      </CardContent>
    </Card>
  );
}

export function StageHistorySection({ company }: { company: CompanyDetail }) {
  const { activeSequence, closedSequences } = company;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Stufenverlauf</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4 text-sm">
        {activeSequence ? (
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2 font-medium">
              Aktuelle Sequenz #{activeSequence.sequenceNumber}:
              <Badge
                variant="outline"
                className={cn(
                  STAGE_COLORS[activeSequence.currentStage].bg,
                  STAGE_COLORS[activeSequence.currentStage].border,
                  STAGE_COLORS[activeSequence.currentStage].text,
                )}
              >
                {STAGE_LABELS[activeSequence.currentStage]}
              </Badge>
            </div>
            <ul className="flex flex-col gap-0.5 text-muted-foreground">
              {activeSequence.stageChanges.map((change) => (
                <li key={change.id} className="flex items-center gap-2">
                  {formatDate(change.changedAt)} —{" "}
                  <span className={STAGE_COLORS[change.stage].text}>
                    {STAGE_LABELS[change.stage]}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <div className="text-muted-foreground">keine aktive Sequenz</div>
        )}

        {closedSequences.length > 0 && (
          <div className="flex flex-col gap-2">
            <Separator />
            <div className="font-medium">Vorherige Sequenzen</div>
            {closedSequences.map((seq) => (
              <div key={seq.id} className="flex flex-col text-muted-foreground">
                <span>
                  Sequenz #{seq.sequenceNumber} — {STAGE_LABELS[seq.currentStage]}
                </span>
                {seq.closure && (
                  <span>
                    Abschluss: {seq.closure.result} am {formatDate(seq.closure.closedAt)}
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

/**
 * `NextActionId` -> highlighted section (research.md §3's mapping table,
 * verified against this file's actual sections). `VacancySection`/
 * `StageHistorySection` are never a highlight target - they carry no
 * actionable form - so they're intentionally absent here.
 */
function isCompanyHighlighted(nextAction: NextActionId): boolean {
  return nextAction === "QUALIFY" || nextAction === "EXCLUDED";
}

function isContactHighlighted(nextAction: NextActionId): boolean {
  return nextAction === "SET_CONTACT";
}

function isConnectionRequestHighlighted(nextAction: NextActionId): boolean {
  return (
    nextAction === "SEND_CONNECTION_REQUEST" ||
    nextAction === "ACCEPT_CONNECTION_REQUEST"
  );
}

function isVideoHighlighted(nextAction: NextActionId): boolean {
  return (
    nextAction === "SEND_VIDEO" ||
    nextAction === "RECORD_VIDEO_VIEW" ||
    nextAction === "AWAIT_RESPONSE"
  );
}

function isClosureHighlighted(nextAction: NextActionId): boolean {
  return nextAction === "RECORD_CLOSURE" || nextAction === "REOPEN";
}

export function CompanyDetailSections({
  company,
  nextAction,
}: {
  company: CompanyDetail;
  nextAction: NextActionId;
}) {
  return (
    <div className="flex flex-col gap-4">
      <NextStepBanner nextAction={nextAction} />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <CompanySection
          company={company}
          nextAction={nextAction}
          highlighted={isCompanyHighlighted(nextAction)}
        />
        <VacancySection company={company} />
        <ContactSection
          company={company}
          nextAction={nextAction}
          highlighted={isContactHighlighted(nextAction)}
        />
        <ConnectionRequestSection
          company={company}
          nextAction={nextAction}
          highlighted={isConnectionRequestHighlighted(nextAction)}
        />
        <VideoSection
          company={company}
          nextAction={nextAction}
          highlighted={isVideoHighlighted(nextAction)}
        />
        <ClosureSection
          company={company}
          nextAction={nextAction}
          highlighted={isClosureHighlighted(nextAction)}
        />
        <StageHistorySection company={company} />
      </div>
    </div>
  );
}

