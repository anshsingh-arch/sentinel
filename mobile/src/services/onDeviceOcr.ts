export type TurnSenderRole = "counterparty" | "user" | "unknown";

export interface OcrTurnDraft {
  id: string;
  senderRole: TurnSenderRole;
  content: string;
}

export interface SelectedScreenshot {
  uri: string;
  width: number;
  height: number;
  mimeType: string;
  fileSize?: number;
}

export interface OnDeviceOcrResult {
  engine: "mlkit_on_device" | "manual_review";
  rawText: string;
  turns: OcrTurnDraft[];
  notice: string;
  warning?: string;
}

export type OnDeviceOcrAdapter = (uri: string) => Promise<string>;

let registeredAdapter: OnDeviceOcrAdapter | null = null;

/**
 * Dev builds with native ML Kit (e.g. `@react-native-ml-kit/text-recognition`)
 * can register their recognizer at app startup without breaking Expo Go/Web bundling.
 */
export function registerOnDeviceOcrAdapter(adapter: OnDeviceOcrAdapter): void {
  registeredAdapter = adapter;
}

const SPEAKER_RE = /^([A-Za-z][A-Za-z0-9 _.-]{0,24}):\s+(.+)$/;
const USER_NAMES = new Set(["you", "me", "self", "user"]);

/**
 * Converts pasted chat text, share-sheet text, or raw OCR lines into editable turn drafts.
 */
export function parseTranscriptToTurns(raw: string): OcrTurnDraft[] {
  const lines = raw
    .split(/\r?\n+/)
    .map((line) => line.trim())
    .filter(Boolean);

  return lines.map((line, index) => {
    const match = SPEAKER_RE.exec(line);
    if (match) {
      const speaker = match[1].trim().toLowerCase();
      return {
        id: `turn-${Date.now()}-${index}`,
        senderRole: USER_NAMES.has(speaker) ? "user" : "counterparty",
        content: match[2].trim(),
      };
    }
    return {
      id: `turn-${Date.now()}-${index}`,
      senderRole: "counterparty",
      content: line,
    };
  });
}

export function formatTurnsToTranscript(turns: OcrTurnDraft[]): string {
  return turns
    .filter((t) => t.content.trim().length > 0)
    .map((t) => `${t.senderRole === "user" ? "You" : "Sender"}: ${t.content.trim()}`)
    .join("\n");
}

/**
 * Runs on-device OCR first before any text leaves the user's phone.
 * In Expo Go / Web (no native ML Kit linked), returns an honest manual-review draft
 * instead of fabricating text from an unknown screenshot.
 */
export async function runOnDeviceOcr(asset: SelectedScreenshot): Promise<OnDeviceOcrResult> {
  const qualityWarning =
    asset.width > 0 && asset.width < 320
      ? "Low-resolution screenshot detected — please verify extracted wording carefully."
      : undefined;

  if (registeredAdapter) {
    try {
      const extracted = await registeredAdapter(asset.uri);
      const trimmed = extracted.trim();
      if (trimmed) {
        return {
          engine: "mlkit_on_device",
          rawText: trimmed,
          turns: parseTranscriptToTurns(trimmed),
          notice: "Text extracted on-device. Review or edit turns before sending to SENTINEL.",
          warning: qualityWarning,
        };
      }
      return {
        engine: "mlkit_on_device",
        rawText: "",
        turns: [{ id: `turn-${Date.now()}-0`, senderRole: "counterparty", content: "" }],
        notice: "No readable text found on-device. Type or paste the visible message lines below.",
        warning: qualityWarning,
      };
    } catch {
      return {
        engine: "manual_review",
        rawText: "",
        turns: [{ id: `turn-${Date.now()}-0`, senderRole: "counterparty", content: "" }],
        notice: "On-device OCR could not read this image. Enter the visible chat lines below.",
        warning: qualityWarning,
      };
    }
  }

  return {
    engine: "manual_review",
    rawText: "",
    turns: [{ id: `turn-${Date.now()}-0`, senderRole: "counterparty", content: "" }],
    notice:
      "On-device ML Kit OCR runs in an Expo Dev Build. In Expo Go/Web, type or paste the visible chat lines below before sending to SENTINEL (your screenshot stays on your device).",
    warning: qualityWarning,
  };
}
