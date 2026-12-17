import type { PluginSurfaceProps } from "@getpaseo/plugin/client";
import { useSettings } from "@getpaseo/plugin/client";
import {
  SettingsAction,
  SettingsCard,
  SettingsInput,
  SettingsSection,
  SettingsSwitch,
  useToast,
} from "@getpaseo/plugin/client/ui";
import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import {
  DEFAULT_THRESHOLDS,
  quotaGuardSettings,
  type ProviderQuotaRule,
  type QuotaGuardSettings,
} from "../shared/settings";

interface ProviderDraft {
  uid: number;
  match: string;
  enabled: boolean;
  warnPct: string;
  criticalPct: string;
}

interface Draft {
  contextEnabled: boolean;
  contextWarnTokens: string;
  contextCriticalTokens: string;
  turnsEnabled: boolean;
  turnsWarn: string;
  quotaEnabled: boolean;
  providerQuotas: ProviderDraft[];
}

let nextProviderUid = 1;

function toDraft(values: QuotaGuardSettings): Draft {
  return {
    contextEnabled: values.contextEnabled,
    contextWarnTokens: String(values.contextWarnTokens),
    contextCriticalTokens: String(values.contextCriticalTokens),
    turnsEnabled: values.turnsEnabled,
    turnsWarn: String(values.turnsWarn),
    quotaEnabled: values.quotaEnabled,
    providerQuotas: values.providerQuotas.map((r) => ({
      uid: nextProviderUid++,
      match: r.match,
      enabled: r.enabled,
      warnPct: String(r.warnPct),
      criticalPct: String(r.criticalPct),
    })),
  };
}

function parseDraft(draft: Draft): {
  values: QuotaGuardSettings | null;
  errors: Record<string, string>;
} {
  const errors: Record<string, string> = {};

  const parseIntField = (raw: string, key: string): number | undefined => {
    const trimmed = raw.trim();
    const num = Number(trimmed);
    if (!trimmed || !Number.isFinite(num)) {
      errors[key] = "Enter a number.";
      return undefined;
    }
    if (!Number.isInteger(num) || num < 1) {
      errors[key] = "Enter a whole number above 0.";
      return undefined;
    }
    return num;
  };

  const parsePctField = (raw: string, key: string): number | undefined => {
    const trimmed = raw.trim();
    const num = Number(trimmed);
    if (!trimmed || !Number.isFinite(num) || num < 0 || num > 100) {
      errors[key] = "Use a value from 0 to 100.";
      return undefined;
    }
    return num;
  };

  const contextWarnTokens = parseIntField(draft.contextWarnTokens, "contextWarnTokens");
  const contextCriticalTokens = parseIntField(
    draft.contextCriticalTokens,
    "contextCriticalTokens",
  );
  const turnsWarn = parseIntField(draft.turnsWarn, "turnsWarn");

  if (
    contextWarnTokens !== undefined &&
    contextCriticalTokens !== undefined &&
    contextCriticalTokens <= contextWarnTokens
  ) {
    errors.contextCriticalTokens = "Must be greater than the warning threshold.";
  }

  const providerQuotas: ProviderQuotaRule[] = [];
  draft.providerQuotas.forEach((p, idx) => {
    const match = p.match.trim();
    if (!match) {
      errors[`provider.${idx}.match`] = "Enter a provider name or ID.";
    }
    const warnPct = parsePctField(p.warnPct, `provider.${idx}.warnPct`);
    const criticalPct = parsePctField(p.criticalPct, `provider.${idx}.criticalPct`);
    if (warnPct !== undefined && criticalPct !== undefined && criticalPct < warnPct) {
      errors[`provider.${idx}.criticalPct`] = "Must be ≥ warn %.";
    }
    if (match && warnPct !== undefined && criticalPct !== undefined) {
      providerQuotas.push({
        match,
        enabled: p.enabled,
        warnPct,
        criticalPct,
      });
    }
  });

  if (
    Object.keys(errors).length > 0 ||
    contextWarnTokens === undefined ||
    contextCriticalTokens === undefined ||
    turnsWarn === undefined
  ) {
    return { values: null, errors };
  }

  return {
    values: {
      contextEnabled: draft.contextEnabled,
      contextWarnTokens,
      contextCriticalTokens,
      turnsEnabled: draft.turnsEnabled,
      turnsWarn,
      quotaEnabled: draft.quotaEnabled,
      quotaWarnPct: providerQuotas[0]?.warnPct ?? DEFAULT_THRESHOLDS.quotaWarnPct,
      quotaCriticalPct: providerQuotas[0]?.criticalPct ?? DEFAULT_THRESHOLDS.quotaCriticalPct,
      providerQuotas,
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

  useEffect(() => {
    if (!ready || dirty) return;
    setDraft(toDraft(ready.values));
    setBaseRevision(ready.revision);
    setFormEpoch((e) => e + 1);
  }, [ready?.revision, dirty]);

  const currentDraft = draft ?? (ready ? toDraft(ready.values) : null);

  if (!currentDraft) {
    return (
      <SettingsSection title="Quota Guard">
        <Text style={{ color: theme.colors.foregroundMuted }}>Loading settings...</Text>
      </SettingsSection>
    );
  }

  const { values: parsedValues, errors } = parseDraft(currentDraft);
  const revision = baseRevision ?? ready?.revision ?? null;
  const canSave = dirty && parsedValues !== null && revision !== null && !settings.saving;

  const updateDraft = (updater: (prev: Draft) => Draft) => {
    setDirty(true);
    setDraft((prev) => updater(prev ?? currentDraft));
  };

  const handleSave = async () => {
    if (!parsedValues || !revision) return;
    try {
      const ok = await settings.save(parsedValues, revision);
      if (ok) {
        setDirty(false);
        toast.show("Quota Guard settings saved");
      } else {
        toast.show("Settings changed elsewhere; reloaded latest values");
        setDirty(false);
      }
    } catch (err) {
      toast.show(err instanceof Error ? err.message : "Failed to save settings");
    }
  };

  const handleReset = async () => {
    try {
      await settings.reset();
      setDirty(false);
      toast.show("Reset to default thresholds");
    } catch (err) {
      toast.show(err instanceof Error ? err.message : "Failed to reset settings");
    }
  };

  return (
    <View style={{ gap: 16 }}>
      <SettingsSection title="Context Guard">
        <SettingsCard>
          <SettingsSwitch
            label="Enable context guard"
            hint="Warn or alert when conversation context grows large."
            value={currentDraft.contextEnabled}
            onValueChange={(value) =>
              updateDraft((prev) => ({ ...prev, contextEnabled: value }))
            }
          />
          {currentDraft.contextEnabled ? (
            <>
              <SettingsInput
                key={`ctx-warn-${formEpoch}`}
                label="Context warning (tokens)"
                hint="Show an amber context pill at or above this size."
                initialValue={currentDraft.contextWarnTokens}
                onChangeText={(value) =>
                  updateDraft((prev) => ({ ...prev, contextWarnTokens: value }))
                }
                placeholder={String(DEFAULT_THRESHOLDS.contextWarnTokens)}
                error={errors.contextWarnTokens}
              />
              <SettingsInput
                key={`ctx-crit-${formEpoch}`}
                label="Context critical (tokens)"
                hint="Show a red pill with Compact now at or above this size."
                initialValue={currentDraft.contextCriticalTokens}
                onChangeText={(value) =>
                  updateDraft((prev) => ({ ...prev, contextCriticalTokens: value }))
                }
                placeholder={String(DEFAULT_THRESHOLDS.contextCriticalTokens)}
                error={errors.contextCriticalTokens}
              />
            </>
          ) : null}
        </SettingsCard>
      </SettingsSection>

      <SettingsSection title="Turns Guard">
        <SettingsCard>
          <SettingsSwitch
            label="Enable turns guard"
            hint="Warn when a session exceeds a turn count."
            value={currentDraft.turnsEnabled}
            onValueChange={(value) =>
              updateDraft((prev) => ({ ...prev, turnsEnabled: value }))
            }
          />
          {currentDraft.turnsEnabled ? (
            <SettingsInput
              key={`turns-warn-${formEpoch}`}
              label="Turns warning"
              hint="Warn after this many user turns in the conversation."
              initialValue={currentDraft.turnsWarn}
              onChangeText={(value) =>
                updateDraft((prev) => ({ ...prev, turnsWarn: value }))
              }
              placeholder={String(DEFAULT_THRESHOLDS.turnsWarn)}
              error={errors.turnsWarn}
            />
          ) : null}
        </SettingsCard>
      </SettingsSection>

      <SettingsSection title="Provider Quotas">
        <SettingsCard>
          <SettingsSwitch
            label="Enable provider quota guard"
            hint="Track usage windows for each provider below with separate thresholds."
            value={currentDraft.quotaEnabled}
            onValueChange={(value) =>
              updateDraft((prev) => ({ ...prev, quotaEnabled: value }))
            }
          />
        </SettingsCard>

        {currentDraft.quotaEnabled ? (
          <View style={{ gap: 10 }}>
            {currentDraft.providerQuotas.map((rule, idx) => (
              <SettingsCard key={rule.uid}>
                <SettingsSwitch
                  label={rule.match.trim() || `Provider #${idx + 1}`}
                  hint="Enable quota alerts for providers matching this name/ID."
                  value={rule.enabled}
                  onValueChange={(value) =>
                    updateDraft((prev) => ({
                      ...prev,
                      providerQuotas: prev.providerQuotas.map((item, i) =>
                        i === idx ? { ...item, enabled: value } : item,
                      ),
                    }))
                  }
                />
                <SettingsInput
                  key={`prov-match-${rule.uid}-${formEpoch}`}
                  label="Provider match"
                  hint="Substring matched against provider ID or name (e.g. claude, antigravity, openai)."
                  initialValue={rule.match}
                  onChangeText={(value) =>
                    updateDraft((prev) => ({
                      ...prev,
                      providerQuotas: prev.providerQuotas.map((item, i) =>
                        i === idx ? { ...item, match: value } : item,
                      ),
                    }))
                  }
                  placeholder="claude"
                  error={errors[`provider.${idx}.match`]}
                />
                <SettingsInput
                  key={`prov-warn-${rule.uid}-${formEpoch}`}
                  label="Warning (%)"
                  initialValue={rule.warnPct}
                  onChangeText={(value) =>
                    updateDraft((prev) => ({
                      ...prev,
                      providerQuotas: prev.providerQuotas.map((item, i) =>
                        i === idx ? { ...item, warnPct: value } : item,
                      ),
                    }))
                  }
                  placeholder="85"
                  error={errors[`provider.${idx}.warnPct`]}
                />
                <SettingsInput
                  key={`prov-crit-${rule.uid}-${formEpoch}`}
                  label="Critical (%)"
                  initialValue={rule.criticalPct}
                  onChangeText={(value) =>
                    updateDraft((prev) => ({
                      ...prev,
                      providerQuotas: prev.providerQuotas.map((item, i) =>
                        i === idx ? { ...item, criticalPct: value } : item,
                      ),
                    }))
                  }
                  placeholder="100"
                  error={errors[`provider.${idx}.criticalPct`]}
                />
                <SettingsAction
                  label="Remove"
                  actionLabel="Remove provider"
                  onPress={() =>
                    updateDraft((prev) => ({
                      ...prev,
                      providerQuotas: prev.providerQuotas.filter((_, i) => i !== idx),
                    }))
                  }
                />
              </SettingsCard>
            ))}

            <SettingsCard>
              <SettingsAction
                label="New provider rule"
                actionLabel="Add provider"
                onPress={() =>
                  updateDraft((prev) => ({
                    ...prev,
                    providerQuotas: [
                      ...prev.providerQuotas,
                      {
                        uid: nextProviderUid++,
                        match: "",
                        enabled: true,
                        warnPct: "85",
                        criticalPct: "100",
                      },
                    ],
                  }))
                }
              />
            </SettingsCard>
          </View>
        ) : null}
      </SettingsSection>

      <SettingsSection title="Actions">
        <SettingsCard>
          <SettingsAction
            label="Save changes"
            actionLabel={settings.saving ? "Saving..." : "Save"}
            onPress={() => void handleSave()}
            disabled={!canSave}
          />
          <SettingsAction
            label="Restore defaults"
            actionLabel="Reset defaults"
            onPress={() => void handleReset()}
            disabled={settings.saving}
          />
        </SettingsCard>
      </SettingsSection>
    </View>
  );
}
