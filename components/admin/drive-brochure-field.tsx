"use client";

import { Link2 } from "lucide-react";
import { driveBrochure } from "@/lib/drive-brochure";

export function DriveBrochureField({ value, onChange }: {
  value: string;
  onChange: (value: string) => void;
}) {
  const file = driveBrochure(value);
  return (
    <div>
      <label className="block">
        <span className="text-xs font-medium text-ink/75">Link del brochure en Google Drive</span>
        <span className="relative mt-2 block">
          <Link2 className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink/40" />
          <input type="url" className="form-input pl-10" value={value}
            onChange={e => onChange(e.target.value)}
            aria-invalid={Boolean(value.trim() && !file)}
            placeholder="https://drive.google.com/file/d/…/view" />
        </span>
      </label>
      <p className="mt-2 text-xs text-ink/65">
        Compartí el PDF en Drive con acceso de lector para cualquier persona que tenga el enlace.
      </p>
      {file ? (
        <a className="mt-2 inline-block text-sm text-accent-700 underline" href={file.view} target="_blank" rel="noopener noreferrer">
          Ver brochure en Drive ↗
        </a>
      ) : value.trim() ? (
        <p role="alert" className="mt-2 text-sm text-red-700">Pegá el enlace de un archivo de Google Drive. Los enlaces a carpetas no son válidos.</p>
      ) : null}
    </div>
  );
}
