import { useState, type ReactNode } from "react";
import {
  Building2,
  FileText,
  HardDrive,
  Scale,
  Shield,
  UserRound,
  Video,
  WifiOff,
} from "lucide-react";

import { Mark } from "@/components/layout/Mark";
import { useSettingsStore } from "@/store/settings-store";
import { cn } from "@/utils/cn";

const SECTIONS = [
  { id: "privacy", label: "Privacy", icon: Shield },
  { id: "terms", label: "Terms", icon: Scale },
  { id: "permissions", label: "Permissions", icon: Video },
  { id: "files", label: "Your files", icon: FileText },
  { id: "ownership", label: "Ownership", icon: Building2 },
] as const;

type SectionId = (typeof SECTIONS)[number]["id"];

const FACTS = [
  { icon: WifiOff, title: "Offline" },
  { icon: UserRound, title: "No account" },
  { icon: HardDrive, title: "Local files" },
  { icon: Building2, title: "Owner" },
] as const;

export function LegalPage() {
  const [section, setSection] = useState<SectionId>("privacy");
  const version = useSettingsStore((state) => state.info?.version);

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <header>
        <div className="flex items-center gap-4">
          <Mark className="size-14 shrink-0" />
          <div className="min-w-0">
            <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground">
              Lupleg Studios
            </p>
            <h1 className="mt-2 text-[2rem] leading-none font-medium tracking-tight">Legal</h1>
          </div>
        </div>
        <p className="mt-4 max-w-xl text-sm leading-6 text-muted-foreground">
          Paroom is owned and developed by Lupleg Studios. These notes cover privacy, terms,
          permissions, your files, and ownership.
        </p>
        <p className="mt-2 text-sm text-muted-foreground">
          Last updated December 19, 2026
          {version ? ` · Version ${version}` : ""}
        </p>
      </header>

      <section className="rounded-[1.4rem] border border-border bg-card p-5 shadow-soft">
        <div className="flex items-start gap-4">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-muted text-foreground">
            <Building2 className="size-5" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground">
              Owner and developer
            </p>
            <h2 className="mt-2 text-lg font-medium tracking-tight">Lupleg Studios</h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              Lupleg Studios owns Paroom and develops the desktop recorder. Recordings, settings, and
              the library stay on this computer.
            </p>
          </div>
        </div>
      </section>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {FACTS.map((fact) => {
          const Icon = fact.icon;
          return (
            <div
              key={fact.title}
              className="flex min-h-24 flex-col items-center justify-center gap-3 rounded-[1.4rem] border border-border bg-card px-3 py-4 text-center shadow-soft"
            >
              <span className="flex size-11 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
                <Icon className="size-5" />
              </span>
              <span className="text-sm font-medium tracking-tight">{fact.title}</span>
            </div>
          );
        })}
      </section>

      <div
        className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5"
        role="tablist"
        aria-label="Legal documents"
      >
        {SECTIONS.map((item) => {
          const Icon = item.icon;
          const selected = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              id={`legal-tab-${item.id}`}
              aria-selected={selected}
              aria-controls="legal-panel"
              onClick={() => setSection(item.id)}
              className={cn(
                "flex min-h-24 flex-col items-center justify-center gap-2 rounded-[1.4rem] border px-3 py-4 text-center transition-colors",
                selected
                  ? "border-foreground bg-foreground text-background"
                  : "border-border bg-card text-foreground shadow-soft hover:bg-accent",
              )}
            >
              <Icon className="size-5" />
              <span className="text-sm font-medium">{item.label}</span>
            </button>
          );
        })}
      </div>

      <article
        id="legal-panel"
        role="tabpanel"
        aria-labelledby={`legal-tab-${section}`}
        className="rounded-2xl border border-border bg-card p-5 shadow-soft sm:p-6"
      >
        {section === "privacy" ? <PrivacyPolicy /> : null}
        {section === "terms" ? <Terms /> : null}
        {section === "permissions" ? <Permissions /> : null}
        {section === "files" ? <YourFiles /> : null}
        {section === "ownership" ? <Ownership /> : null}
      </article>

      <footer className="pb-2 text-sm leading-6 text-muted-foreground">
        © 2026 Lupleg Studios. Paroom is owned and developed by Lupleg Studios.
      </footer>
    </div>
  );
}

function PrivacyPolicy() {
  return (
    <LegalDoc
      title="Privacy Policy"
      intro="This policy explains what Paroom stores, what it uses while you record, and what stays on this computer. Lupleg Studios owns and develops Paroom."
    >
      <LegalBlock n={1} title="Who is responsible">
        Lupleg Studios is the owner and developer of Paroom. This policy covers the Paroom desktop
        app on this computer.
      </LegalBlock>
      <LegalBlock n={2} title="What stays on this computer">
        Paroom stores the recordings you make and the details needed to list them: title, date,
        duration, size, file path, recording mode, and the camera or microphone name used for that
        recording. A thumbnail is stored when one is created. Settings such as resolution, frame
        rate, quality, countdown, webcam bubble position, theme, save folder, and the default camera
        and microphone choice are stored in a local database on this machine.
      </LegalBlock>
      <LegalBlock n={3} title="Where those files live">
        Video files are saved in the recordings folder shown in Settings and on Home. On macOS the
        default folder is Movies/Paroom. On Windows the default folder is Videos/Paroom. You can
        choose another folder in Settings. The library database lives in Paroom’s local app data
        folder on this computer. The database keeps titles and details. The video itself stays in
        the recordings folder.
      </LegalBlock>
      <LegalBlock n={4} title="Camera, microphone, and screen">
        Camera preview, microphone audio, and screen capture are used only to make the recording you
        start. During a screen or area recording, the camera can appear as a circular portrait on
        top of the capture. Those signals are written into the local video file. Paroom does not
        send them off this computer.
      </LegalBlock>
      <LegalBlock n={5} title="What Paroom does not collect">
        Paroom does not create a user account and does not ask you to sign in. It does not upload
        recordings, camera video, microphone audio, or library details to a Lupleg Studios or Paroom
        server. There is no advertising profile and no telemetry upload from the recorder.
      </LegalBlock>
      <LegalBlock n={6} title="Network">
        The recorder works without a network connection. Connecting this computer to a network does
        not cause Paroom to upload recordings, settings, or library details. Closing the network
        does not change the library, playback, or deletion of local files.
      </LegalBlock>
      <LegalBlock n={7} title="Operating system permissions">
        Screen, camera, and microphone access are granted through this computer’s operating system.
        The system may keep its own record of those permissions. Paroom uses that access only when
        a recording or preview needs it.
      </LegalBlock>
      <LegalBlock n={8} title="How long information is kept">
        Recordings and library details stay on this computer until you delete them in Paroom or
        remove the files yourself. Deleting a recording in Paroom removes the library entry, the
        video file, and its thumbnail from this computer. Paroom does not keep a second copy online,
        so a deleted file cannot be restored from a server.
      </LegalBlock>
      <LegalBlock n={9} title="Changes to this policy">
        If this privacy policy changes, the date at the top of the Legal screen will change with it.
      </LegalBlock>
    </LegalDoc>
  );
}

function Terms() {
  return (
    <LegalDoc
      title="Terms and Conditions"
      intro="By using Paroom you agree to these terms. Paroom is a local recording tool owned and developed by Lupleg Studios."
    >
      <LegalBlock n={1} title="The agreement">
        These terms apply when you install or use Paroom. If you do not agree, stop using the app
        and uninstall it. Lupleg Studios provides Paroom as a desktop recorder for this computer.
      </LegalBlock>
      <LegalBlock n={2} title="License to use Paroom">
        Lupleg Studios grants you permission to install and use Paroom on computers you control.
        The software is also published under the MIT License. The copyright notice and permission
        notice in that license stay with copies of the software.
      </LegalBlock>
      <LegalBlock n={3} title="Your recordings">
        You decide what to record. You are responsible for having the right to capture the screen,
        camera, microphone, and any other content that appears in a recording, and for how you use
        or share the file afterwards.
      </LegalBlock>
      <LegalBlock n={4} title="Consent and private material">
        Do not use Paroom to record people or private material without permission where the law
        requires it, or to capture content you are not allowed to copy. You are responsible for
        following the recording and privacy laws that apply to you.
      </LegalBlock>
      <LegalBlock n={5} title="Acceptable use">
        Use Paroom as a local recorder. Do not use it to interfere with this computer, to capture
        material you have no right to capture, or to present someone else’s recording as if Paroom
        or Lupleg Studios created it.
      </LegalBlock>
      <LegalBlock n={6} title="Local storage">
        Paroom saves files in the recordings folder on this computer. You are responsible for disk
        space, backups, and keeping those files safe. Deleting a recording in Paroom removes the
        catalog entry, the video file, and its thumbnail from this computer.
      </LegalBlock>
      <LegalBlock n={7} title="Permissions and this computer">
        Capture, camera, and audio depend on this computer and the permissions you grant. If the
        system blocks screen, camera, or microphone access, Paroom cannot record that source.
      </LegalBlock>
      <LegalBlock n={8} title="Studios editing">
        Studios is the editing area inside Paroom. You can arrange clips on a multi-track timeline,
        mix audio, add titles and captions, correct color, and export a new MP4 while the original
        recording stays on this computer.
      </LegalBlock>
      <LegalBlock n={9} title="Updates">
        Lupleg Studios may update Paroom. An update can change recording, library, or settings
        behavior. Continued use after an update means you accept the terms shown in that version.
      </LegalBlock>
      <LegalBlock n={10} title="The software is provided as is">
        Paroom is provided as is, without warranty of any kind, to the extent the law allows.
        Capture quality, device support, and available disk space depend on this computer.
      </LegalBlock>
      <LegalBlock n={11} title="Limitation of liability">
        To the extent the law allows, Lupleg Studios is not liable for lost recordings, lost
        profits, or other damages that come from using or being unable to use Paroom, including
        disk failure, accidental deletion, or a recording you were not able to start.
      </LegalBlock>
      <LegalBlock n={12} title="Stopping use">
        You can stop using Paroom at any time by quitting and uninstalling the app. Recordings
        already saved in the recordings folder stay on this computer unless you delete them.
      </LegalBlock>
      <LegalBlock n={13} title="Changes to these terms">
        If these terms change, the date at the top of the Legal screen will change with them.
      </LegalBlock>
    </LegalDoc>
  );
}

function Permissions() {
  return (
    <LegalDoc
      title="Permissions"
      intro="Paroom asks the operating system for access only when a preview or recording needs it. Lupleg Studios does not receive those camera, microphone, or screen signals."
    >
      <LegalBlock n={1} title="Why Paroom asks">
        A recording can include the display, a selected area, the camera, and the microphone. The
        operating system controls each of those sources. Paroom can use a source only after you
        allow it.
      </LegalBlock>
      <LegalBlock n={2} title="Screen recording">
        Screen capture needs permission to record the display or a selected area. Without that
        permission, full screen and selected area recording cannot start. Camera-only recording
        does not capture the display.
      </LegalBlock>
      <LegalBlock n={3} title="Camera">
        The camera is used for the face preview and for the circular portrait that can stay on top
        of a screen or area recording. You can drag that portrait while recording. Camera-only
        recording uses the camera and does not capture the display.
      </LegalBlock>
      <LegalBlock n={4} title="Microphone">
        Microphone access is used when a recording includes audio from this computer’s default
        input. If microphone access is blocked, Paroom can still try to save the picture without
        sound.
      </LegalBlock>
      <LegalBlock n={5} title="If access is denied">
        If screen recording is blocked, full screen and selected area modes cannot start. If the
        camera is blocked, the face preview and camera recording cannot start. If the microphone is
        blocked, a recording may be saved without audio.
      </LegalBlock>
      <LegalBlock n={6} title="Changing access on macOS">
        Open System Settings, then Privacy & Security. Review Screen Recording, Camera, and
        Microphone for Paroom. After changing screen recording access, quit and reopen Paroom if
        the system asks you to.
      </LegalBlock>
      <LegalBlock n={7} title="Changing access on Windows">
        Open Settings, then Privacy & security. Review camera and microphone access for desktop
        apps, and allow Paroom to capture the screen if Windows asks. Paroom cannot record a source
        the system has blocked.
      </LegalBlock>
      <LegalBlock n={8} title="What Paroom cannot do">
        Paroom cannot grant itself a permission the operating system has denied. It also cannot
        record a camera, microphone, or display that this computer does not provide.
      </LegalBlock>
    </LegalDoc>
  );
}

function YourFiles() {
  return (
    <LegalDoc
      title="Your files"
      intro="Your recordings belong on this computer. Lupleg Studios does not keep a cloud copy of the files you record in Paroom."
    >
      <LegalBlock n={1} title="Where videos live">
        Recordings are saved as video files in the recordings folder shown in Settings and on Home.
        The default folder is Movies/Paroom on macOS and Videos/Paroom on Windows. You can change
        that folder in Settings.
      </LegalBlock>
      <LegalBlock n={2} title="Where the library lives">
        The library database stores the title, date, duration, size, and file path. It does not
        store the video itself. That database stays in Paroom’s local app data folder on this
        computer.
      </LegalBlock>
      <LegalBlock n={3} title="Opening a recording">
        You can open a recording from the library. Paroom asks this computer to open the video
        file. If the file is no longer in the recordings folder, Paroom cannot play it.
      </LegalBlock>
      <LegalBlock n={4} title="Deleting a recording">
        Deleting a recording removes it from the library and deletes the video file and thumbnail
        from this computer. Stop a recording before deleting it. Deletion in Paroom is permanent on
        this machine.
      </LegalBlock>
      <LegalBlock n={5} title="No cloud copy">
        Paroom does not upload recordings and does not keep a second copy online. If a file is
        deleted or the disk fails, Lupleg Studios cannot restore it from a server.
      </LegalBlock>
      <LegalBlock n={6} title="Backups and disk space">
        You are responsible for backups and for free space on this computer. Long or high-quality
        recordings use more disk space. Change resolution, frame rate, or quality in Settings if
        you want smaller files.
      </LegalBlock>
      <LegalBlock n={7} title="Uninstalling Paroom">
        Uninstalling the app does not by itself remove videos already saved in the recordings
        folder. Delete those files yourself if you no longer want them on this computer.
      </LegalBlock>
    </LegalDoc>
  );
}

function Ownership() {
  return (
    <LegalDoc
      title="Ownership"
      intro="Paroom is owned and developed by Lupleg Studios. This section names the owner, the copyright, and the license that covers the software."
    >
      <LegalBlock n={1} title="Owner and developer">
        Lupleg Studios owns Paroom and develops the desktop app. This Legal screen identifies
        Lupleg Studios as the owner and developer.
      </LegalBlock>
      <LegalBlock n={2} title="The product">
        Paroom is a local screen recorder. It can capture the display, a selected area, or the
        camera, and it keeps the recording on this computer. Studios inside Paroom edits those
        recordings and is part of the same product.
      </LegalBlock>
      <LegalBlock n={3} title="Copyright">
        Copyright © 2026 Lupleg Studios. The Paroom name, the app mark, and the Paroom software
        belong to Lupleg Studios, except for third-party components that keep their own licenses.
      </LegalBlock>
      <LegalBlock n={4} title="MIT License">
        Paroom is published under the MIT License. You may use, copy, modify, and distribute the
        software under that license, as long as the copyright notice and permission notice stay
        with copies of the software. The software is provided as is, without warranty.
      </LegalBlock>
      <LegalBlock n={5} title="Third-party software">
        Paroom is built with third-party software, including Tauri and React. Those components
        remain under their own licenses. Lupleg Studios does not claim ownership of those
        third-party projects.
      </LegalBlock>
      <LegalBlock n={6} title="Your recordings">
        Lupleg Studios does not claim ownership of the videos you record. You keep responsibility
        for the content you capture and for any copy you share.
      </LegalBlock>
      <LegalBlock n={7} title="No account with Lupleg Studios">
        Using Paroom does not create a Lupleg Studios account. The app does not ask you to sign in
        to record, open the library, or change settings.
      </LegalBlock>
    </LegalDoc>
  );
}

function LegalDoc({
  title,
  intro,
  children,
}: {
  title: string;
  intro: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-5">
      <div>
        <h2 className="text-lg font-medium tracking-tight text-foreground">{title}</h2>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">{intro}</p>
      </div>
      <div className="flex flex-col gap-4">{children}</div>
    </div>
  );
}

function LegalBlock({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <section className="border-t border-border pt-4">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium text-foreground">
          {n}
        </span>
        <div className="min-w-0">
          <h3 className="font-medium text-foreground">{title}</h3>
          <p className="mt-1 text-sm leading-6 text-muted-foreground">{children}</p>
        </div>
      </div>
    </section>
  );
}
