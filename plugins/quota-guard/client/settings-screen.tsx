import type { PluginSurfaceProps } from "@getpaseo/plugin/client";
import { useSettings } from "@getpaseo/plugin/client";
import {
  SettingsAction,
  SettingsCard,
  SettingsInput,
  SettingsSection,
  useToast,
} from "@getpaseo/plugin/client/ui";
import { useEffect, useState } from "react";
import { Text } from "react-native";
import {
  DEFAULT_THRESHOLDS,
  quotaGuardSettings,
  type QuotaGuardSettings,
} from "../shared/settings";

type FieldKey = keyof QuotaGuardSettings;
type Draft = Record<FieldKey, string>;

const FIELDS: ReadonlyArray<{
  key: FieldKey;
  label: string;
  hint: string;
  placeholder: string;
  integer: boolean;
}> = [
  {
    key: "contextWarnTokens",
    label: "Context warning (tokens)",
    hint: "Show an amber context pill at or above this size.",
    placeholder: String(DEFAULT_THRESHOLDS.contextWarnTokens),
    integer: true,
  },
  {
    key: "contextCriticalTokens",
    label: "Context critical (tokens)",
    hint: "Show a red pill with Compact now at or above this size.",
    placeholder: String(DEFAULT_THRESHOLDS.contextCriticalTokens),
    integer: true,
  },
  {
    key: "turnsWarn",
    label: "Turns warning",
    hint: "Warn after this many user turns in the conversation.",
    placeholder: String(DEFAULT_THRESHOLDS.turnsWarn),
    integer: true,
  },
  {
    key: "quotaWarnPct",
    label: "Quota warning (%)",
    hint: "Warn when a Claude or Antigravity quota window reaches this percent.",
    placeholder: String(DEFAULT_THRESHOLDS.quotaWarnPct),
    integer: false,
  },
];

function toDraft(values: QuotaGuardSettings): Draft {
  return {
    contextWarnTokens: String(values.contextWarnTokens),
    contextCriticalTokens: String(values.contextCriticalTokens),
    turnsWarn: String(values.turnsWarn),
    quotaWarnPct: String(values.quotaWarnPct),
  };
}

function parseDraft(draft: Draft): {
  values: QuotaGuardSettings | null;
  errors: Partial<Record<FieldKey, string>>;
} {
  const errors: Partial<Record<FieldKey, string>> = {};
  const parsed: Partial<Record<FieldKey, number>> = {};

  for (const field of FIELDS) {
    const raw = draft[field.key].trim();
    const value = Number(raw);
    if (!raw || !Number.isFinite(value)) {
      errors[field.key] = "Enter a number.";
      continue;
    }
    if (field.integer && !Number.isInteger(value)) {
      errors[field.key] = "Enter a whole number.";
      continue;
    }
    if (field.key === "quotaWarnPct") {
      if (value < 0 || value > 100) {
        errors[field.key] = "Use a value from 0 to 100.";
        continue;
      }
    } else if (value < 1) {
      errors[field.key] = "Use a value above 0.";
      continue;
    }
    parsed[field.key] = value;
  }

  if (
    parsed.contextWarnTokens !== undefined &&
    parsed.contextCriticalTokens !== undefined &&
    parsed.contextCriticalTokens <= parsed.contextWarnTokens
  ) {
    errors.contextCriticalTokens = "Must be greater than the warning threshold.";
  }

  if (
    Object.keys(errors).length > 0 ||
    parsed.contextWarnTokens === undefined ||
    parsed.contextCriticalTokens === undefined ||
    parsed.turnsWarn === undefined ||
    parsed.quotaWarnPct === undefined
  ) {
    return { values: null, errors };
  }

  return {
    values: {
      contextWarnTokens: parsed.contextWarnTokens,
      contextCriticalTokens: parsed.contextCriticalTokens,
      turnsWarn: parsed.turnsWarn,
      quotaWarnPct: parsed.quotaWarnPct,
    },
    errors,
  };
}

export function QuotaGuardSettingsScreen({ theme }: PluginSurfaceProps) {
  const settings = useSettings(quotaGuardSettings);
  const toast = useToast();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [baseRevision, setBaseRevision] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [formEpoch, setFormEpoch] = useState(0);

  const ready = settings.status === "ready" ? settings : null;
  const readyWarn = ready?.values.contextWarnTokens;
  const readyCritical = ready?.values.contextCriticalTokens;
  const readyTurns = ready?.values.turnsWarn;
  const readyQuota = ready?.values.quotaWarnPct;
  const readyRevision = ready?.revision ?? null;

  useEffect(() => {
    if (
      readyWarn === undefined ||
      readyCritical === undefined ||
      readyTurns === undefined ||
      readyQuota === undefined ||
      dirty
    ) {
      return;
    }
    setDraft({
      contextWarnTokens: String(readyWarn),
      contextCriticalTokens: String(readyCritical),
      turnsWarn: String(readyTurns),
      quotaWarnPct: String(readyQuota),
    });
    setBaseRevision(readyRevision);
  }, [readyWarn, readyCritical, readyTurns, readyQuota, readyRevision, dirty]);

  const fallbackDraft = ready ? toDraft(ready.values) : null;
  const effectiveDraft = draft ?? fallbackDraft;
  const effectiveRevision = baseRevision ?? readyRevision;
  const validation = effectiveDraft ? parseDraft(effectiveDraft) : null;

  async function save() {
    if (!validation?.values) return;
    const revision = effectiveRevision;
    if (!revision) {
      toast.error("Thresholds have not loaded yet.");
      return;
    }
    const saved = await settings.save(validation.values, revision);
    if (saved) {
      setDirty(false);
      toast.show("Thresholds saved", { variant: "success" });
    } else {
      toast.error("Could not save thresholds.");
    }
  }

  async function reset() {
    const reset = await settings.reset();
    if (reset) {
      setDirty(false);
      setFormEpoch((epoch) => epoch + 1);
      toast.show("Thresholds reset to defaults", { variant: "success" });
    } else {
      toast.error("Could not reset thresholds.");
    }
  }

  const mutedText = {
    color: theme.colors.foregroundMuted,
    fontSize: theme.fontSize?.base ?? 14,
    lineHeight: 20,
  };

  if (settings.status === "loading") {
    return (
      <SettingsSection title="Quota Guard thresholds">
        <SettingsCard>
          <Text style={mutedText}>Loading thresholds…</Text>
        </SettingsCard>
      </SettingsSection>
    );
  }

  if (settings.status === "error") {
    return (
      <SettingsSection title="Quota Guard thresholds">
        <SettingsCard>
          <Text style={[mutedText, { color: theme.colors.statusDanger }]}>
            {settings.error}
          </Text>
          <SettingsAction
            label="Settings read"
            actionLabel="Retry"
            onPress={() => void settings.reload()}
          />
        </SettingsCard>
      </SettingsSection>
    );
  }

  if (settings.status === "invalid") {
    return (
      <SettingsSection title="Quota Guard thresholds">
        <SettingsCard>
          <Text style={[mutedText, { color: theme.colors.statusDanger }]}>
            Stored thresholds are invalid: {settings.error}
          </Text>
          <SettingsAction
            label="Stored data"
            actionLabel="Reset to defaults"
            onPress={() => void reset()}
          />
        </SettingsCard>
      </SettingsSection>
    );
  }

  return (
    <SettingsSection
      title="Quota Guard thresholds"
      info="Quota Guard keeps its composer pill hidden while context, turns, and provider quotas stay below these thresholds."
    >
      <SettingsCard>
        {effectiveDraft
          ? FIELDS.map((field) => (
              <SettingsInput
                key={`${field.key}-${formEpoch}-${effectiveRevision ?? "initial"}`}
                label={field.label}
                hint={field.hint}
                error={validation?.errors[field.key] ?? null}
                initialValue={effectiveDraft[field.key]}
                placeholder={field.placeholder}
                onChangeText={(text) => {
                  const current = draft ?? fallbackDraft;
                  if (!current) return;
                  setDraft({ ...current, [field.key]: text });
                  setDirty(true);
                }}
              />
            ))
          : null}
        <SettingsAction
          label="Save changes"
          actionLabel={settings.saving ? "Saving…" : "Save"}
          disabled={
            settings.saving || !dirty || validation?.values === null
          }
          onPress={() => void save()}
        />
        <SettingsAction
          label="Defaults"
          hint="Restore the default context, turn, and quota thresholds."
          actionLabel="Reset"
          disabled={settings.saving}
          onPress={() => void reset()}
        />
      </SettingsCard>
      {settings.saveError ? (
        <Text
          style={{
            color: theme.colors.statusDanger,
            fontSize: theme.fontSize?.sm ?? 12,
            marginTop: 8,
            paddingHorizontal: 4,
          }}
        >
          {settings.saveError}
        </Text>
      ) : null}
    </SettingsSection>
  );
}
