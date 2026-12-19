import { useState, type ReactNode } from "react";
import { FileText, Scale, Shield, Video } from "lucide-react";

import { cn } from "@/utils/cn";

const SECTIONS = [
  { id: "privacy", label: "Privacy", icon: Shield },
  { id: "terms", label: "Terms", icon: Scale },
  { id: "permissions", label: "Permissions", icon: Video },
  { id: "files", label: "Your files", icon: FileText },
] as const;

type SectionId = (typeof SECTIONS)[number]["id"];

export function LegalPage() {
  const [section, setSection] = useState<SectionId>("privacy");

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <header>
        <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground">
          Paroom
        </p>
        <h1 className="mt-2 text-[2rem] leading-none font-medium tracking-tight">Legal</h1>
        <p className="mt-3 text-sm text-muted-foreground">Last updated December 19, 2026</p>
      </header>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="tablist" aria-label="Legal documents">
        {SECTIONS.map((item) => {
          const Icon = item.icon;
          const selected = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={selected}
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

      <article className="rounded-2xl border border-border bg-card p-5 shadow-soft sm:p-6">
        {section === "privacy" ? <PrivacyPolicy /> : null}
        {section === "terms" ? <Terms /> : null}
        {section === "permissions" ? <Permissions /> : null}
        {section === "files" ? <YourFiles /> : null}
      </article>
    </div>
  );
}

function PrivacyPolicy() {
  return (
    <LegalDoc title="Privacy Policy">
      <p>
        Paroom is a local screen recorder. Recordings, settings, and the library stay on this
        computer. The app does not require an account, and it does not upload recordings.
      </p>
      <LegalBlock title="What stays on this computer">
        Video files, recording titles, duration, size, and the folder you choose are stored locally.
        Settings such as resolution, countdown, theme, and save location are stored in a local
        database on this machine.
      </LegalBlock>
      <LegalBlock title="What Paroom does not collect">
        Paroom does not create a user account, does not ask you to sign in, and does not send
        recordings, camera video, microphone audio, or library details to a Paroom server. There is
        no advertising profile and no telemetry upload from the recorder.
      </LegalBlock>
      <LegalBlock title="Camera, microphone, and screen">
        Camera preview, microphone audio, and screen capture are used only to make the recording you
        start. Those signals are written into the local video file. They are not sent off this
        computer by Paroom.
      </LegalBlock>
      <LegalBlock title="Network">
        The recorder works without a network connection. Closing the network does not change the
        library, playback, or deletion of local files.
      </LegalBlock>
    </LegalDoc>
  );
}

function Terms() {
  return (
    <LegalDoc title="Terms and Conditions">
      <p>
        By using Paroom you agree to these terms. Paroom is provided as a local recording tool for
        this computer.
      </p>
      <LegalBlock title="Your recordings">
        You decide what to record. You are responsible for having the right to capture the screen,
        camera, microphone, and any other content that appears in a recording, and for how you use
        or share the file afterwards.
      </LegalBlock>
      <LegalBlock title="Local storage">
        Paroom saves files in the recordings folder on this computer. You are responsible for disk
        space, backups, and keeping those files safe. Deleting a recording in Paroom removes the
        catalog entry and the video file from this computer.
      </LegalBlock>
      <LegalBlock title="Acceptable use">
        Do not use Paroom to record people or private material without permission where the law
        requires it, or to capture content you are not allowed to copy.
      </LegalBlock>
      <LegalBlock title="The software">
        Paroom is provided as is. Capture, camera, and audio depend on this computer and the
        permissions you grant. Features marked coming soon, including Studios editing, are not
        available until they are added.
      </LegalBlock>
    </LegalDoc>
  );
}

function Permissions() {
  return (
    <LegalDoc title="Permissions">
      <p>
        Paroom asks the operating system for access only when a recording needs it.
      </p>
      <LegalBlock title="Screen recording">
        Screen capture needs permission to record the display or a selected area. Without that
        permission, full screen and selected area recording cannot start.
      </LegalBlock>
      <LegalBlock title="Camera">
        The camera is used for the face preview and for the circular portrait that can stay on top
        of the recording. Camera-only recording uses the camera and does not capture the display.
      </LegalBlock>
      <LegalBlock title="Microphone">
        Microphone access is used when a recording includes audio from this computer’s default
        input.
      </LegalBlock>
      <LegalBlock title="Changing access">
        You can change screen, camera, and microphone permission in the system settings for this
        computer. Paroom cannot record a source the system has blocked.
      </LegalBlock>
    </LegalDoc>
  );
}

function YourFiles() {
  return (
    <LegalDoc title="Your files">
      <LegalBlock title="Where files live">
        Recordings are saved as video files in the recordings folder shown in Settings and on Home.
        The library database stores the title and details, not the video itself.
      </LegalBlock>
      <LegalBlock title="Opening and deleting">
        You can open a recording from the library. Deleting a recording removes it from the library
        and deletes the video file from this computer.
      </LegalBlock>
      <LegalBlock title="No cloud copy">
        Paroom does not keep a second copy online. If a file is deleted or the disk fails, Paroom
        cannot restore it from a server.
      </LegalBlock>
    </LegalDoc>
  );
}

function LegalDoc({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-4 text-sm leading-6 text-muted-foreground">
      <h2 className="text-lg font-medium tracking-tight text-foreground">{title}</h2>
      {children}
    </div>
  );
}

function LegalBlock({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="font-medium text-foreground">{title}</h3>
      <p className="mt-1">{children}</p>
    </section>
  );
}
