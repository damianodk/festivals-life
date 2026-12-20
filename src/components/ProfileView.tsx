import React, { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  IconAward,
  IconBuildingStadium,
  IconCamera,
  IconCheck,
  IconCopy,
  IconDownload,
  IconExternalLink,
  IconLogout,
  IconMapPin,
  IconMusic,
  IconPalette,
  IconPlus,
  IconRefresh,
  IconSettings,
  IconSparkles,
  IconTrash,
  IconUpload,
  IconWallet,
  IconWorld,
} from "@tabler/icons-react";
import type {
  ArtistMeta,
  BucketItem,
  Concert,
  EventMeta,
  PublicProfileSettings,
  PublicProfileSummary,
  StreamingProvider,
  ThemeId,
  TripExpense,
  UserSettings,
} from "../types";
import { THEME_PROFILES } from "../lib/themes";
import { CURRENCIES_LIST } from "../lib/catalogs";
import type { VisibilityLevel } from "../lib/socialPhase3";
import { VisibilityPicker } from "./ui/VisibilityPicker";
import { ComboSelect } from "./ui/ComboSelect";
import { GlassSwitch } from "./ui/LiquidGlass";
import { PassportCard } from "./PassportCard";
import { VenuePassport } from "./VenuePassport";
import { FinanceTab } from "./FinanceTab";

interface ProfileViewProps {
  userEmail: string;
  isCloud: boolean;
  avatarUrl?: string;
  defaultVisibility?: VisibilityLevel;
  defaultCurrency?: string;
  settings: UserSettings;
  cityCoords?: Record<string, [number, number]>;
  eventsMeta?: Record<string, EventMeta>;
  tripExpenses?: TripExpense[];
  theme: ThemeId;
  streamingProvider: StreamingProvider;
  publicProfile: PublicProfileSettings;
  followingList: PublicProfileSummary[];
  bucketList: BucketItem[];
  allConcerts: Concert[];
  artistsMetaCache: Record<string, ArtistMeta>;
  onUploadAvatar?: (file: File) => Promise<void>;
  onRemoveAvatar?: () => Promise<void>;
  onDefaultVisibilityChange?: (vis: VisibilityLevel) => Promise<void>;
  onDefaultCurrencyChange?: (cur: string) => Promise<void>;
  onSaveHometown: (city: string) => Promise<void>;
  onThemeChange: (t: ThemeId) => void;
  onStreamingChange: (p: StreamingProvider) => void;
  onSyncArtists: () => Promise<void>;
  onSavePublicProfile: (p: PublicProfileSettings) => Promise<void>;
  onSearchProfiles?: (q: string) => Promise<PublicProfileSummary[]>;
  onFollow?: (targetId: string) => Promise<void>;
  onUnfollow?: (targetId: string) => Promise<void>;
  onOpenConcertMatch?: (username: string) => Promise<void>;
  onOpenTicket?: (concert: Concert) => void;
  onAddBucket: (artist: string, notes: string) => Promise<void>;
  onDeleteBucket: (id: number) => Promise<void>;
  onOpenWrapped: () => void;
  onExportXLSX: () => void;
  onTriggerImport: () => void;
  onLogout: () => Promise<void>;
}

const STREAMING_OPTIONS: { id: StreamingProvider; label: string }[] = [
  { id: "spotify", label: "Spotify" },
  { id: "apple", label: "Apple Music" },
  { id: "youtube", label: "YouTube Music" },
  { id: "tidal", label: "Tidal" },
];

export const ProfileView: React.FC<ProfileViewProps> = ({
  userEmail,
  isCloud,
  avatarUrl = "",
  defaultVisibility = "public",
  defaultCurrency = "PLN",
  settings,
  cityCoords,
  eventsMeta = {},
  tripExpenses = [],
  theme,
  streamingProvider,
  publicProfile,
  followingList,
  bucketList,
  allConcerts,
  artistsMetaCache,
  onUploadAvatar,
  onRemoveAvatar,
  onDefaultVisibilityChange,
  onDefaultCurrencyChange,
  onSaveHometown,
  onThemeChange,
  onStreamingChange,
  onSyncArtists,
  onSavePublicProfile,
  onOpenTicket,
  onAddBucket,
  onDeleteBucket,
  onOpenWrapped,
  onExportXLSX,
  onTriggerImport,
  onLogout,
}) => {
  const [profileSubTab, setProfileSubTab] = useState<"settings" | "passport" | "finance">(
    "settings"
  );
  const [passportMode, setPassportMode] = useState<"stamps" | "venues">("stamps");

  const [hometownInput, setHometownInput] = useState(settings.hometown || "Poznań");
  const [savingHome, setSavingHome] = useState(false);

  const [pubDraft, setPubDraft] = useState<PublicProfileSettings>(publicProfile);
  const [savingPub, setSavingPub] = useState(false);

  const [currencyInput, setCurrencyInput] = useState(defaultCurrency || "PLN");
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  const [bucketArtist, setBucketArtist] = useState("");
  const [bucketNotes, setBucketNotes] = useState("");

  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setHometownInput(settings.hometown || "Poznań");
  }, [settings.hometown]);

  useEffect(() => {
    setPubDraft(publicProfile);
  }, [publicProfile]);

  useEffect(() => {
    setCurrencyInput(defaultCurrency || "PLN");
  }, [defaultCurrency]);

  const seenArtistsSet = useMemo(
    () => new Set(allConcerts.map((c) => (c.artysta || "").trim().toLowerCase()).filter(Boolean)),
    [allConcerts]
  );

  const quickStats = useMemo(() => {
    const cities = new Set(
      allConcerts.map((c) => (c.miasto || "").trim().toLowerCase()).filter(Boolean)
    );
    return {
      concerts: allConcerts.length,
      artists: seenArtistsSet.size,
      cities: cities.size,
      following: followingList.length,
    };
  }, [allConcerts, seenArtistsSet, followingList.length]);

  const initials = (publicProfile.display_name || publicProfile.username || userEmail || "FL")
    .slice(0, 2)
    .toUpperCase();

  const publicLink = publicProfile.username
    ? `${location.origin}${location.pathname}?u=${encodeURIComponent(publicProfile.username)}`
    : "";

  const handleAvatarSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !onUploadAvatar) return;
    setUploadingAvatar(true);
    try {
      await onUploadAvatar(file);
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleCopyLink = async () => {
    if (!publicLink) return;
    try {
      await navigator.clipboard.writeText(publicLink);
      toast.success("Skopiowano link do Twojego profilu!");
    } catch {
      toast.info(publicLink);
    }
  };

  return (
    <div className="space-y-5 pb-8">
      <input
        ref={avatarInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleAvatarSelected}
      />

      {/* 1. Karta profilu: wyśrodkowany awatar przechodzący przez Dynamic Island + liczby KPI w 1 linii */}
      <section className="fl-surface otera-hero rounded-3xl border border-[var(--border)] bg-[var(--surface)] px-4 py-6 sm:p-6">
        <div className="flex flex-col items-center text-center">
                    <div className="relative mx-auto h-[88px] w-[88px] shrink-0">
            <button
              type="button"
              onClick={() => onUploadAvatar && avatarInputRef.current?.click()}
              className="h-full w-full overflow-hidden rounded-full border-2 border-[var(--border-strong)] bg-[var(--surface-2)] shadow-md"
              aria-label="Twój awatar"
            >
              {avatarUrl ? (
                <img src={avatarUrl} alt="Twój awatar" className="h-full w-full object-cover" />
              ) : (
                <div className="grid h-full w-full place-items-center font-display text-2xl font-extrabold">
                  {initials}
                </div>
              )}
            </button>
            {onUploadAvatar && (
              <button
                type="button"
                disabled={uploadingAvatar}
                onClick={() => avatarInputRef.current?.click()}
                title="Zmień awatar"
                aria-label="Zmień awatar"
                className="absolute -bottom-1 -right-1 grid h-8 w-8 place-items-center rounded-full border border-[var(--border-strong)] bg-[var(--accent)] text-[var(--accent-ink,#fff)] shadow-md hover:opacity-90"
              >
                <IconCamera size={15} stroke={2} />
              </button>
            )}
          </div>


          <h2 className="mt-3.5 max-w-full truncate font-display text-xl font-extrabold sm:text-2xl">
            {publicProfile.display_name ||
              (publicProfile.username ? `@${publicProfile.username}` : "Twój profil")}
          </h2>

          <div className="mt-0.5 flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 font-mono text-xs text-[var(--text-muted)]">
            {publicProfile.username && (
              <span className="font-semibold text-[var(--accent)]">@{publicProfile.username}</span>
            )}
            <span className="truncate">{userEmail || "Tryb lokalny"}</span>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5">
            {onUploadAvatar && (
              <button
                type="button"
                disabled={uploadingAvatar}
                onClick={() => avatarInputRef.current?.click()}
                className="fl-btn !px-3 !py-1 !text-xs"
              >
                <IconCamera size={13} />
                {uploadingAvatar ? "Wysyłanie..." : avatarUrl ? "Zmień zdjęcie" : "Dodaj awatar"}
              </button>
            )}
            {avatarUrl && onRemoveAvatar && (
              <button
                type="button"
                onClick={onRemoveAvatar}
                className="fl-btn fl-btn-danger !px-2.5 !py-1 !text-xs"
              >
                <IconTrash size={13} /> Usuń
              </button>
            )}
          </div>

          {/* 4 kafelki KPI — liczby zawsze w jednej linii (bez łamania 3-cyfrowych wyników) */}
          <div className="mt-5 grid w-full max-w-lg grid-cols-4 gap-2">
            {[
              { lbl: "Koncerty", val: quickStats.concerts },
              { lbl: "Artyści", val: quickStats.artists },
              { lbl: "Miasta", val: quickStats.cities },
              { lbl: "Znajomi", val: quickStats.following },
            ].map((s) => (
              <div
                key={s.lbl}
                className="rounded-2xl border border-[var(--border)] bg-[var(--surface-2)]/85 px-1.5 py-2.5 text-center backdrop-blur-sm"
              >
                <div className="tabular-nums whitespace-nowrap font-display text-[15px] font-extrabold leading-tight tracking-tight sm:text-lg">
                  {s.val}
                </div>
                <div className="mt-1 truncate text-[10px] text-[var(--text-muted)]">{s.lbl}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Karta Wrapped Studio 9:16 */}
      <section className="fl-surface flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-[var(--border)] bg-[var(--surface)] px-5 py-4">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 font-display text-sm font-extrabold">
            <IconSparkles size={16} className="text-[var(--accent)]" />
            <span>Wrapped Studio 9:16</span>
          </div>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
            Karta podsumowania Stories — wygeneruj grafikę 1080×1920 z wybranego roku lub całej historii.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenWrapped}
          className="fl-btn fl-btn-primary shrink-0 !px-4 !py-2 !text-xs"
        >
          Stwórz kartę na Stories
        </button>
      </section>

      {/* 2. Nawigacja sekcji profilu: Ustawienia | Paszport | Finanse (prywatne) */}
      <div className="grid grid-cols-3 gap-1.5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-1.5">
        {(
          [
            { id: "settings", label: "Ustawienia", icon: <IconSettings size={15} /> },
            { id: "passport", label: "Paszport", icon: <IconAward size={15} /> },
            { id: "finance", label: "Finanse", icon: <IconWallet size={15} /> },
          ] as const
        ).map((tab) => {
          const active = profileSubTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setProfileSubTab(tab.id)}
              className={`flex flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-2 transition-all sm:flex-row sm:gap-1.5 sm:px-3 sm:py-2.5 ${
                active
                  ? "bg-[var(--accent)] text-[var(--accent-ink,#fff)] shadow-sm"
                  : "text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
              }`}
            >
              {tab.icon}
              <span className="whitespace-nowrap text-[11px] font-bold sm:text-xs">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* ZAKŁADKA PASZPORT: Odznaki | Miejscówki */}
      {profileSubTab === "passport" && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] p-1">
            <button
              type="button"
              onClick={() => setPassportMode("stamps")}
              className={`inline-flex items-center justify-center gap-1.5 rounded-full py-2 text-xs font-bold transition-colors ${
                passportMode === "stamps"
                  ? "bg-[var(--accent)] text-[var(--accent-ink,#fff)]"
                  : "text-[var(--text-muted)] hover:text-[var(--text)]"
              }`}
            >
              <IconAward size={15} /> Odznaki i Pieczątki
            </button>
            <button
              type="button"
              onClick={() => setPassportMode("venues")}
              className={`inline-flex items-center justify-center gap-1.5 rounded-full py-2 text-xs font-bold transition-colors ${
                passportMode === "venues"
                  ? "bg-[var(--accent)] text-[var(--accent-ink,#fff)]"
                  : "text-[var(--text-muted)] hover:text-[var(--text)]"
              }`}
            >
              <IconBuildingStadium size={15} /> Paszport Miejscówek
            </button>
          </div>

          {passportMode === "stamps" ? (
            <PassportCard
              concerts={allConcerts}
              eventsMeta={eventsMeta}
              settings={settings}
              cityCoords={cityCoords}
              ownerLabel={
                publicProfile.display_name || publicProfile.username || userEmail || "FEST LIFE"
              }
            />
          ) : (
            <VenuePassport concerts={allConcerts} onOpenTicket={onOpenTicket} />
          )}
        </div>
      )}

      {/* ZAKŁADKA FINANSE */}
      {profileSubTab === "finance" && (
        <FinanceTab
          allConcerts={allConcerts}
          tripExpenses={tripExpenses}
          eventsMeta={eventsMeta}
          defaultCurrency={defaultCurrency}
        />
      )}

      {/* ZAKŁADKA USTAWIENIA */}
      {profileSubTab === "settings" && (
        <>
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {/* Profil Publiczny & Udostępnianie */}
            <section className="fl-surface space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-base font-bold">Profil publiczny i nick</h3>
                  <p className="text-xs text-[var(--text-muted)]">
                    Umożliwia znajomym znalezienie Cię w wyszukiwarce i Concert Match 1v1
                  </p>
                </div>
                <IconWorld size={18} className="shrink-0 text-[var(--accent)]" />
              </div>

              <div className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)]/75 px-3.5 py-2.5 text-xs">
                <span className="font-semibold">Udostępnij mój profil publicznie</span>
                <GlassSwitch
                  checked={pubDraft.is_public}
                  onCheckedChange={(checked) => setPubDraft((p) => ({ ...p, is_public: checked }))}
                  aria-label="Udostępnij mój profil publicznie"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">
                    Twój @nick (bez spacji)
                  </label>
                  <input
                    className="fl-input w-full text-xs"
                    value={pubDraft.username}
                    onChange={(e) => setPubDraft((p) => ({ ...p, username: e.target.value }))}
                    placeholder="np. damian"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">
                    Nazwa wyświetlana
                  </label>
                  <input
                    className="fl-input w-full text-xs"
                    value={pubDraft.display_name}
                    onChange={(e) => setPubDraft((p) => ({ ...p, display_name: e.target.value }))}
                    placeholder="np. Damian"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">
                    Krótkie bio
                  </label>
                  <input
                    className="fl-input w-full text-xs"
                    value={pubDraft.bio}
                    onChange={(e) => setPubDraft((p) => ({ ...p, bio: e.target.value }))}
                    placeholder="np. Festiwale, pierwszy rząd i kolekcjonowanie kilometrów"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={savingPub}
                  onClick={async () => {
                    setSavingPub(true);
                    try {
                      await onSavePublicProfile(pubDraft);
                    } finally {
                      setSavingPub(false);
                    }
                  }}
                  className="fl-btn fl-btn-primary !text-xs"
                >
                  <IconCheck size={14} /> {savingPub ? "Zapisywanie..." : "Zapisz profil"}
                </button>

                {publicProfile.is_public && publicLink && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleCopyLink}
                      className="fl-btn !px-2.5 !py-1.5 !text-xs"
                    >
                      <IconCopy size={13} /> Kopiuj link
                    </button>
                    <a
                      href={publicLink}
                      target="_blank"
                      rel="noreferrer"
                      className="fl-btn !px-2.5 !py-1.5 !text-xs"
                    >
                      Podgląd <IconExternalLink size={13} />
                    </a>
                  </div>
                )}
              </div>
            </section>

            {/* Ustawienia domyślne */}
            <section className="fl-surface space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
              <h3 className="font-display text-base font-bold">Ustawienia aplikacji i prywatności</h3>

              {onDefaultVisibilityChange && (
                <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3">
                  <VisibilityPicker
                    compact
                    label="Domyślna widoczność nowych koncertów"
                    value={defaultVisibility}
                    onChange={(vis) => onDefaultVisibilityChange(vis)}
                  />
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {onDefaultCurrencyChange && (
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">
                      Domyślna waluta biletów
                    </label>
                    <div className="flex gap-1.5">
                      <ComboSelect
                        className="flex-1"
                        value={currencyInput}
                        onChange={(v) => setCurrencyInput(v.toUpperCase())}
                        options={CURRENCIES_LIST}
                        placeholder="PLN"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          onDefaultCurrencyChange(currencyInput.trim().toUpperCase() || "PLN")
                        }
                        className="fl-btn fl-btn-primary !px-3 !text-xs"
                      >
                        OK
                      </button>
                    </div>
                  </div>
                )}

                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">
                    Hometown (baza do kilometrów)
                  </label>
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      setSavingHome(true);
                      try {
                        await onSaveHometown(hometownInput);
                      } finally {
                        setSavingHome(false);
                      }
                    }}
                    className="flex gap-1.5"
                  >
                    <div className="relative flex-1">
                      <IconMapPin
                        size={14}
                        className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
                      />
                      <input
                        className="fl-input w-full !pl-8 text-xs"
                        value={hometownInput}
                        onChange={(e) => setHometownInput(e.target.value)}
                        placeholder="Poznań"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={savingHome}
                      className="fl-btn fl-btn-primary !px-3 !text-xs"
                    >
                      {savingHome ? "..." : "OK"}
                    </button>
                  </form>
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)]">
                  <IconPalette size={14} /> Motyw kolorystyczny
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {(Object.keys(THEME_PROFILES) as ThemeId[]).map((tid) => (
                    <button
                      key={tid}
                      type="button"
                      onClick={() => onThemeChange(tid)}
                      className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                        theme === tid
                          ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink,#fff)]"
                          : "border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)] hover:border-[var(--border-strong)]"
                      }`}
                    >
                      <span className="truncate">{THEME_PROFILES[tid].label}</span>
                      {theme === tid && <IconCheck size={14} />}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)]">
                  <IconMusic size={14} /> Platforma muzyczna (linki i playlisty)
                </div>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                  {STREAMING_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onStreamingChange(opt.id)}
                      className={`rounded-xl border px-2.5 py-2 text-xs font-semibold transition-colors ${
                        streamingProvider === opt.id
                          ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink,#fff)]"
                          : "border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-muted)] hover:text-[var(--text)]"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </section>
          </div>

          {/* Bucket List */}
          <section className="fl-surface space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <div>
              <h3 className="font-display text-base font-bold">
                Bucket List — Lista Marzeń ({bucketList.length})
              </h3>
              <p className="text-xs text-[var(--text-muted)]">
                Artyści automatycznie odhaczają się jako zaliczeni, gdy dopiszesz ich do historii
              </p>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!bucketArtist.trim()) return;
                await onAddBucket(bucketArtist.trim(), bucketNotes.trim());
                setBucketArtist("");
                setBucketNotes("");
              }}
              className="grid grid-cols-1 gap-2 sm:grid-cols-[1.2fr_1.5fr_auto]"
            >
              <input
                required
                className="fl-input text-xs"
                value={bucketArtist}
                onChange={(e) => setBucketArtist(e.target.value)}
                placeholder="Artysta do zobaczenia na żywo (np. Frank Ocean)"
              />
              <input
                className="fl-input text-xs"
                value={bucketNotes}
                onChange={(e) => setBucketNotes(e.target.value)}
                placeholder="Notatka (np. Najlepiej na Open’erze lub w Berlinie)"
              />
              <button type="submit" className="fl-btn fl-btn-primary !text-xs">
                <IconPlus size={14} /> Dodaj
              </button>
            </form>

            {bucketList.length === 0 ? (
              <p className="py-3 text-center text-xs text-[var(--text-muted)]">
                Twoja Lista Marzeń jest jeszcze pusta.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {bucketList.map((item) => {
                  const seen =
                    item.seen || seenArtistsSet.has(item.artist.trim().toLowerCase());
                  const meta = artistsMetaCache[item.artist.trim().toLowerCase()];
                  return (
                    <div
                      key={item.id}
                      className={`flex items-center justify-between gap-2.5 rounded-xl border p-3 ${
                        seen
                          ? "border-emerald-500/40 bg-emerald-500/10"
                          : "border-[var(--border)] bg-[var(--surface-2)]"
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        {meta?.image_url ? (
                          <img
                            src={meta.image_url}
                            alt={item.artist}
                            className="artist-portrait h-9 w-9 shrink-0 rounded-full border border-[var(--border)]"
                          />
                        ) : (
                          <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[var(--surface)] font-display text-xs font-bold">
                            {item.artist.slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 truncate text-xs font-bold">
                            <span className="truncate">{item.artist}</span>
                            {seen && (
                              <span className="rounded-full bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-500">
                                Zaliczony ✓
                              </span>
                            )}
                          </div>
                          {item.notes && (
                            <div className="truncate text-[11px] text-[var(--text-muted)]">
                              {item.notes}
                            </div>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteBucket(item.id)}
                        className="fl-btn fl-btn-danger shrink-0 !p-1.5"
                        title="Usuń z Bucket List"
                      >
                        <IconTrash size={13} />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Narzędzia, dane i konto */}
          <section className="fl-surface rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <h3 className="mb-3 font-display text-base font-bold">Narzędzia, dane i konto</h3>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={onOpenWrapped} className="fl-btn fl-btn-primary !text-xs">
                <IconSparkles size={14} /> Wrapped Studio 9:16
              </button>
              {isCloud && (
                <button type="button" onClick={onSyncArtists} className="fl-btn !text-xs">
                  <IconRefresh size={14} /> Synchronizuj zdjęcia artystów
                </button>
              )}
              <button type="button" onClick={onExportXLSX} className="fl-btn !text-xs">
                <IconDownload size={14} /> Eksport Excel (.xlsx)
              </button>
              <button type="button" onClick={onTriggerImport} className="fl-btn !text-xs">
                <IconUpload size={14} /> Import (.xlsx / .json)
              </button>
              {isCloud && (
                <button
                  type="button"
                  onClick={onLogout}
                  className="fl-btn fl-btn-danger ml-auto !text-xs"
                >
                  <IconLogout size={14} /> Wyloguj się
                </button>
              )}
            </div>
          </section>
        </>
      )}
    </div>
  );
};