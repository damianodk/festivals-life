import React, { useState } from "react";
import { BottomSheet } from "./BottomSheet";

interface InfoTipProps {
  title: string;
  description: string;
}

export const InfoTip: React.FC<InfoTipProps> = ({ title, description }) => {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        className="info-tip"
        aria-label={`Wyjaśnienie: ${title}`}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen(true);
        }}
      >
        i
      </button>

      <BottomSheet
        open={open}
        onOpenChange={setOpen}
        title={title}
        description="Wyjaśnienie metryki"
        maxWidthClass="max-w-md"
      >
        <p className="whitespace-pre-line pb-2 text-[13.5px] leading-relaxed text-[var(--text)]">
          {description}
        </p>
      </BottomSheet>
    </>
  );
};