#!/usr/bin/env node
"use strict";

const fs = require("node:fs");
const { isDeepStrictEqual } = require("node:util");

const VALID_GATES = ["A", "B", "AB", "ut-entry", "C", "qa-handoff", "D", "E", "F"];
const PENDING_GATES = ["A", "B", "AB", "C", "D", "E", "F"];
const STANDALONE_OPTIONAL_META_GATES = ["ut-entry", "D", "E", "F"];
const DEV_REVIEW_ROLES = ["developer", "code-reviewer"];
const STANDALONE_LOCAL_ROLES = [
  "developer",
  "code-reviewer",
  "qa-auditor",
  "qa-owner",
  "release-auditor",
  "release-owner",
];
const LOGICAL_ROLES = [
  "fr-requirements",
  "fr-designer",
  "fr-design-reviewer",
  "fr-developer",
  "fr-code-reviewer",
  "fr-test-case-author",
  "fr-test-case-reviewer",
  "fr-test-executor",
  "fr-qa-auditor",
  "fr-qa-owner",
  "fr-release-auditor",
  "fr-release-owner",
];
const READ_ONLY_ROLES = [
  "fr-requirements",
  "fr-design-reviewer",
  "fr-code-reviewer",
  "fr-test-case-reviewer",
  "fr-qa-auditor",
  "fr-release-auditor",
];
const DEFECT_RETURN_SOURCES = ["ut", "qa", "release"];
const CODE_REVIEW_ROUND_LIMIT = 5;
const SPECIAL_CHECK_STATUSES = ["passed", "failed", "blocked", "not-run", "waived"];
const DELIVERY_MODES = ["merge-after-qa", "trunk-based"];
const LITE_REDLINE_KEYS = [
  "crossModuleContractChange",
  "securityOrPermissionChange",
  "deviceFlashOrPersistentStateChange",
  "majorArchitectureOrMigrationTradeoff",
  "unresolvedRequirementAmbiguity",
];
const VALID_GATE_STATUSES = ["pending", "confirmed", "waived", "invalidated"];
const VALID_ROLE_STATUSES = ["not-started", "active", "completed", "waived", "blocked"];
const VALID_READ_ONLY_MODES = ["enforced", "verified-zero-write", "na"];

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isNonEmptyString(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function isIntInRange(value, minValue, maxValue) {
  return Number.isInteger(value) && value >= minValue && value <= maxValue;
}

function sameResponsibilities(left, right) {
  return Array.isArray(left) &&
    Array.isArray(right) &&
    left.length === right.length &&
    new Set(left).size === left.length &&
    new Set(right).size === right.length &&
    left.every((responsibility) => right.includes(responsibility));
}

function validResponsibilities(value, allowedResponsibilities) {
  return Array.isArray(value) &&
    new Set(value).size === value.length &&
    value.every((responsibility) => allowedResponsibilities.includes(responsibility));
}

function addError(errors, code, fieldPath, message) {
  errors.push({ code, path: fieldPath, message });
}

function registerContextClaim(claims, roleId, contextScope, contextId, fieldPath, errors) {
  const compositeKey = `${contextScope}::${contextId}`;
  const existing = claims.get(compositeKey);
  if (existing && existing.roleId !== roleId) {
    addError(
      errors,
      "ROLE_CONTEXT_COLLISION",
      fieldPath,
      `Role "${roleId}" collides with "${existing.roleId}" on contextId "${contextId}" in scope "${contextScope}" (first seen at ${existing.fieldPath})`
    );
    return;
  }
  if (!existing) {
    claims.set(compositeKey, { roleId, fieldPath });
  }
}

function validateMeta(ledger, optionalFlowMeta, errors) {
  const meta = ledger.meta;
  if (!isPlainObject(meta)) {
    addError(errors, "META_MISSING", "meta", "Ledger must include a meta object");
    return null;
  }
  if (meta.schemaVersion !== 1) {
    addError(errors, "SCHEMA_VERSION_INVALID", "meta.schemaVersion", "meta.schemaVersion must be integer 1");
  }
  if (!isNonEmptyString(meta.taskId)) {
    addError(errors, "META_TASK_ID_MISSING", "meta.taskId", "meta.taskId must be a non-empty string");
  }
  if (meta.mode !== "standard" && meta.mode !== "lite" && !(optionalFlowMeta && meta.mode === undefined)) {
    addError(errors, "META_MODE_INVALID", "meta.mode", 'meta.mode must be "standard" or "lite"');
  }
  if (typeof meta.preDraftCases !== "boolean" && !(optionalFlowMeta && meta.preDraftCases === undefined)) {
    addError(errors, "META_PRE_DRAFT_INVALID", "meta.preDraftCases", "meta.preDraftCases must be a boolean");
  }
  if (!isNonEmptyString(meta.updatedAt)) {
    addError(errors, "META_UPDATED_AT_MISSING", "meta.updatedAt", "meta.updatedAt must be a non-empty string");
  }

  if (meta.mode === "lite") {
    if (!isPlainObject(meta.liteRedlines)) {
      addError(
        errors,
        "LITE_REDLINES_MISSING",
        "meta.liteRedlines",
        "lite mode requires explicit meta.liteRedlines evaluation object"
      );
    } else {
      for (const redlineKey of LITE_REDLINE_KEYS) {
        if (typeof meta.liteRedlines[redlineKey] !== "boolean") {
          addError(
            errors,
            "LITE_REDLINE_UNCHECKED",
            `meta.liteRedlines.${redlineKey}`,
            `lite mode requires boolean evaluation for redline "${redlineKey}"`
          );
        }
      }
      for (const [redlineKey, triggered] of Object.entries(meta.liteRedlines)) {
        if (triggered === true) {
          addError(
            errors,
            "LITE_REDLINE_TRIGGERED",
            `meta.liteRedlines.${redlineKey}`,
            `Redline "${redlineKey}" is triggered; lite mode is forbidden and must upgrade to standard`
          );
        }
      }
    }
  } else if (meta.liteRedlines !== undefined && meta.liteRedlines !== null) {
    if (!isPlainObject(meta.liteRedlines)) {
      addError(errors, "LITE_REDLINES_INVALID", "meta.liteRedlines", "meta.liteRedlines must be an object when provided");
    } else {
      for (const [redlineKey, flagValue] of Object.entries(meta.liteRedlines)) {
        if (typeof flagValue !== "boolean") {
          addError(
            errors,
            "LITE_REDLINES_INVALID",
            `meta.liteRedlines.${redlineKey}`,
            `meta.liteRedlines.${redlineKey} must be a boolean`
          );
        }
      }
    }
  }

  return meta.mode;
}

function validateVersions(ledger, errors) {
  const versions = ledger.versions;
  if (!isPlainObject(versions)) {
    addError(errors, "VERSIONS_MISSING", "versions", "Ledger must include a versions object");
    return {};
  }
  if (
    versions.testCasesStatus !== undefined &&
    versions.testCasesStatus !== null &&
    versions.testCasesStatus !== "pre-draft" &&
    versions.testCasesStatus !== "formal"
  ) {
    addError(
      errors,
      "TEST_CASES_STATUS_INVALID",
      "versions.testCasesStatus",
      'versions.testCasesStatus must be "pre-draft", "formal", or null'
    );
  }
  return versions;
}

function validateRoles(ledger, standalone, errors) {
  const roles = ledger.roles;
  if (!isPlainObject(roles)) {
    addError(errors, "ROLES_MISSING", "roles", "Ledger must include a roles object");
    return {};
  }

  const claims = new Map();

  for (const [roleId, roleRecord] of Object.entries(roles)) {
    const basePath = `roles.${roleId}`;
    const isLocalRole = standalone && STANDALONE_LOCAL_ROLES.includes(roleId);
    const flowRoleId = isLocalRole ? `fr-${roleId}` : roleId;
    if (isLocalRole && Object.hasOwn(roles, flowRoleId)) {
      addError(errors, "ROLE_DUPLICATE_ALIAS", basePath, `Roles "${roleId}" and "${flowRoleId}" identify the same logical role`);
    }
    if (!LOGICAL_ROLES.includes(flowRoleId)) {
      addError(errors, "ROLE_UNKNOWN", basePath, `Unknown logical role "${roleId}"`);
      continue;
    }
    if (!isPlainObject(roleRecord)) {
      addError(errors, "ROLE_INVALID", basePath, `Role entry "${roleId}" must be an object`);
      continue;
    }
    if (!VALID_ROLE_STATUSES.includes(roleRecord.status)) {
      addError(
        errors,
        "ROLE_STATUS_INVALID",
        `${basePath}.status`,
        `Role "${roleId}" status must be one of: ${VALID_ROLE_STATUSES.join(", ")}`
      );
      continue;
    }

    const actorType = roleRecord.actorType ?? "agent";
    if (actorType !== "agent" && actorType !== "external-human") {
      addError(
        errors,
        "ROLE_ACTOR_TYPE_INVALID",
        `${basePath}.actorType`,
        'actorType must be "agent" or "external-human"'
      );
      continue;
    }

    if (roleRecord.status === "active" || roleRecord.status === "completed") {
      if (
        (flowRoleId === "fr-qa-owner" || flowRoleId === "fr-release-owner") &&
        !isNonEmptyString(roleRecord.verifiableIdentity)
      ) {
        addError(
          errors,
          "ROLE_VERIFIABLE_IDENTITY_MISSING",
          `${basePath}.verifiableIdentity`,
          `Active/completed role "${roleId}" requires non-empty verifiableIdentity`
        );
      }
      if (!isNonEmptyString(roleRecord.contextId)) {
        addError(errors, "ROLE_CONTEXT_ID_MISSING", `${basePath}.contextId`, `Active/completed role "${roleId}" requires non-empty contextId`);
      }
      if (!isNonEmptyString(roleRecord.contextScope)) {
        addError(errors, "ROLE_CONTEXT_SCOPE_MISSING", `${basePath}.contextScope`, `Active/completed role "${roleId}" requires non-empty contextScope`);
      }
      if (isNonEmptyString(roleRecord.contextId) && isNonEmptyString(roleRecord.contextScope)) {
        registerContextClaim(claims, roleId, roleRecord.contextScope, roleRecord.contextId, `${basePath}.contextId`, errors);
      }

      if (actorType === "agent") {
        if (!isNonEmptyString(roleRecord.runHandle)) {
          addError(errors, "ROLE_RUN_HANDLE_MISSING", `${basePath}.runHandle`, `Agent role "${roleId}" requires non-empty runHandle`);
        }
        if (roleRecord.resumeHandle !== undefined && roleRecord.resumeHandle !== null && !isNonEmptyString(roleRecord.resumeHandle)) {
          addError(errors, "ROLE_RESUME_HANDLE_INVALID", `${basePath}.resumeHandle`, "resumeHandle must be null or a non-empty string");
        }
        if (READ_ONLY_ROLES.includes(flowRoleId)) {
          validateReadOnlyRole(roleId, roleRecord, basePath, errors);
        } else if (roleRecord.readOnlyMode !== undefined && !VALID_READ_ONLY_MODES.includes(roleRecord.readOnlyMode)) {
          addError(errors, "READ_ONLY_MODE_INVALID", `${basePath}.readOnlyMode`, `Invalid readOnlyMode "${roleRecord.readOnlyMode}"`);
        }
      } else {
        if (roleRecord.runHandle !== undefined && roleRecord.runHandle !== null) {
          addError(errors, "EXTERNAL_HUMAN_AGENT_HANDLE", `${basePath}.runHandle`, "External human role must not fabricate an agent runHandle");
        }
        if (roleRecord.resumeHandle !== undefined && roleRecord.resumeHandle !== null) {
          addError(errors, "EXTERNAL_HUMAN_AGENT_HANDLE", `${basePath}.resumeHandle`, "External human role must not fabricate an agent resumeHandle");
        }
      }
    }

    if ((flowRoleId === "fr-qa-owner" || flowRoleId === "fr-release-owner") && roleRecord.responsibilities !== undefined) {
      const allowedResponsibilities = flowRoleId === "fr-release-owner" ? ["maintainer", "release", "product"] : ["qa", "risk"];
      if (
        !Array.isArray(roleRecord.responsibilities) ||
        !validResponsibilities(roleRecord.responsibilities, allowedResponsibilities)
      ) {
        addError(
          errors,
          "ROLE_RESPONSIBILITIES_INVALID",
          `${basePath}.responsibilities`,
          `${roleId} responsibilities must be an array containing only: ${allowedResponsibilities.join(", ")}`
        );
      }
    }

    if (roleRecord.handoffs !== undefined) {
      if (!Array.isArray(roleRecord.handoffs)) {
        addError(errors, "ROLE_HANDOFFS_INVALID", `${basePath}.handoffs`, "handoffs must be an array");
      } else {
        roleRecord.handoffs.forEach((handoff, index) => {
          const handoffPath = `${basePath}.handoffs[${index}]`;
          if (!isPlainObject(handoff)) {
            addError(errors, "ROLE_HANDOFF_INVALID", handoffPath, "Handoff entry must be an object");
            return;
          }
          if (!isNonEmptyString(handoff.reason)) {
            addError(errors, "ROLE_HANDOFF_REASON_MISSING", `${handoffPath}.reason`, "Handoff entry requires non-empty reason");
          }
          const hasIdentitySnapshot = handoff.from !== undefined || handoff.to !== undefined;
          if (hasIdentitySnapshot) {
            if (flowRoleId !== "fr-qa-owner" && flowRoleId !== "fr-release-owner") {
              addError(
                errors,
                "ROLE_HANDOFF_IDENTITY_INVALID",
                handoffPath,
                "Identity snapshots are only supported for qa-owner and release-owner handoffs"
              );
            } else {
              validateOwnerHandoff(roleId, flowRoleId, roleRecord, handoff, handoffPath, errors);
            }
          }
          const handoffScope = isNonEmptyString(handoff.contextScope) ? handoff.contextScope : roleRecord.contextScope;
          if (isNonEmptyString(handoffScope)) {
            if (isNonEmptyString(handoff.fromContextId)) {
              registerContextClaim(claims, roleId, handoffScope, handoff.fromContextId, `${handoffPath}.fromContextId`, errors);
            }
            if (isNonEmptyString(handoff.toContextId)) {
              registerContextClaim(claims, roleId, handoffScope, handoff.toContextId, `${handoffPath}.toContextId`, errors);
            }
          }
        });
        validateOwnerHandoffChain(roleId, flowRoleId, roleRecord, basePath, errors);
      }
    }
  }

  return roles;
}

function validateOwnerHandoff(roleId, flowRoleId, roleRecord, handoff, handoffPath, errors) {
  const allowedResponsibilities = flowRoleId === "fr-release-owner" ? ["maintainer", "release", "product"] : ["qa", "risk"];
  for (const side of ["from", "to"]) {
    const principal = handoff[side];
    const principalPath = `${handoffPath}.${side}`;
    if (!isPlainObject(principal)) {
      addError(errors, "ROLE_HANDOFF_PRINCIPAL_INVALID", principalPath, `${principalPath} must be an identity snapshot object`);
      continue;
    }
    if (principal.actorType !== "external-human") {
      addError(
        errors,
        "EXTERNAL_HUMAN_REQUIRED",
        `${principalPath}.actorType`,
        `${principalPath}.actorType must be "external-human"`
      );
    }
    if (!isNonEmptyString(principal.verifiableIdentity)) {
      addError(
        errors,
        "ROLE_VERIFIABLE_IDENTITY_MISSING",
        `${principalPath}.verifiableIdentity`,
        `${principalPath}.verifiableIdentity must be a non-empty string`
      );
    }
    if (
      !Array.isArray(principal.responsibilities) ||
      !validResponsibilities(principal.responsibilities, allowedResponsibilities)
    ) {
      addError(
        errors,
        "ROLE_RESPONSIBILITIES_INVALID",
        `${principalPath}.responsibilities`,
        `${principalPath}.responsibilities must be an array containing only: ${allowedResponsibilities.join(", ")}`
      );
    }
  }
  if (!isNonEmptyString(handoff.evidence)) {
    addError(
      errors,
      "ROLE_HANDOFF_EVIDENCE_MISSING",
      `${handoffPath}.evidence`,
      "Owner identity handoff requires non-empty evidence"
    );
  }

}

function validateOwnerHandoffChain(roleId, flowRoleId, roleRecord, basePath, errors) {
  if (flowRoleId !== "fr-qa-owner" && flowRoleId !== "fr-release-owner") {
    return;
  }
  const handoffs = Array.isArray(roleRecord.handoffs) ? roleRecord.handoffs : [];
  const identityHandoffs = handoffs.filter((handoff) =>
    isPlainObject(handoff) && (handoff.from !== undefined || handoff.to !== undefined)
  );
  let previousPrincipal = null;
  for (const handoff of identityHandoffs) {
    if (previousPrincipal && isPlainObject(handoff.from)) {
      if (
        handoff.from.verifiableIdentity !== previousPrincipal.verifiableIdentity ||
        handoff.from.actorType !== previousPrincipal.actorType ||
        !sameResponsibilities(handoff.from.responsibilities, previousPrincipal.responsibilities)
      ) {
        addError(
          errors,
          "ROLE_HANDOFF_IDENTITY_MISMATCH",
          `${basePath}.handoffs`,
          "Each identity handoff from principal must match the preceding identity handoff to principal"
        );
      }
    }
    previousPrincipal = isPlainObject(handoff.to) ? handoff.to : previousPrincipal;
  }
  if (previousPrincipal) {
    if (
      previousPrincipal.verifiableIdentity !== roleRecord.verifiableIdentity ||
      previousPrincipal.actorType !== roleRecord.actorType
    ) {
      addError(
        errors,
        "ROLE_HANDOFF_IDENTITY_MISMATCH",
        `${basePath}.handoffs`,
        `Final identity handoff to principal must match current ${roleId} identity and actorType`
      );
    }
    if (!sameResponsibilities(previousPrincipal.responsibilities, roleRecord.responsibilities)) {
      addError(
        errors,
        "ROLE_HANDOFF_RESPONSIBILITIES_MISMATCH",
        `${basePath}.responsibilities`,
        `Current ${roleId} responsibilities must exactly match the final identity handoff to responsibilities`
      );
    }
  }
}

function ownerPrincipals(roleRecord) {
  if (!isPlainObject(roleRecord)) {
    return [];
  }
  const handoffs = Array.isArray(roleRecord.handoffs) ? roleRecord.handoffs : [];
  const historicalPrincipals = handoffs.flatMap((handoff) => {
    if (!isPlainObject(handoff)) {
      return [];
    }
    return [handoff.from, handoff.to].filter((principal) =>
      isPlainObject(principal) && isNonEmptyString(principal.verifiableIdentity)
    );
  });
  return [...historicalPrincipals, roleRecord];
}

function allowedReleaseGateFIdentities(roleRecord) {
  if (!isPlainObject(roleRecord)) {
    return [];
  }
  const handoffs = Array.isArray(roleRecord.handoffs) ? roleRecord.handoffs : [];
  const identityHandoffs = handoffs.filter((handoff) =>
    isPlainObject(handoff) && isPlainObject(handoff.from) && isPlainObject(handoff.to)
  );
  const orderedPrincipals = [
    ...identityHandoffs.map((handoff) => handoff.from),
    roleRecord,
  ];
  let lastReleaseIndex = -1;
  for (let index = orderedPrincipals.length - 1; index >= 0; index -= 1) {
    const principal = orderedPrincipals[index];
    if (
      isPlainObject(principal) &&
      isNonEmptyString(principal.verifiableIdentity) &&
      Array.isArray(principal.responsibilities) &&
      principal.responsibilities.includes("release")
    ) {
      lastReleaseIndex = index;
      break;
    }
  }
  if (lastReleaseIndex === -1) {
    return [];
  }
  const trailingPrincipals = orderedPrincipals.slice(lastReleaseIndex + 1);
  const onlyHandedOffToProduct = trailingPrincipals.every((principal) =>
    isPlainObject(principal) &&
    Array.isArray(principal.responsibilities) &&
    principal.responsibilities.includes("product")
  );
  if (!onlyHandedOffToProduct) {
    return [];
  }
  return [orderedPrincipals[lastReleaseIndex].verifiableIdentity];
}

function validateReadOnlyRole(roleId, roleRecord, basePath, errors) {
  const readOnlyMode = roleRecord.readOnlyMode;
  if (readOnlyMode !== "enforced" && readOnlyMode !== "verified-zero-write") {
    addError(
      errors,
      "READ_ONLY_MODE_INVALID",
      `${basePath}.readOnlyMode`,
      `Read-only role "${roleId}" must use readOnlyMode "enforced" or "verified-zero-write" (got "${String(readOnlyMode)}")`
    );
    return;
  }
  if (readOnlyMode === "verified-zero-write") {
    const evidence = roleRecord.readOnlyEvidence;
    if (!isPlainObject(evidence)) {
      addError(
        errors,
        "READ_ONLY_EVIDENCE_MISSING",
        `${basePath}.readOnlyEvidence`,
        `Role "${roleId}" using verified-zero-write requires readOnlyEvidence object`
      );
      return;
    }
    if (evidence.userApprovedDegradation !== true) {
      addError(
        errors,
        "READ_ONLY_DEGRADATION_UNAPPROVED",
        `${basePath}.readOnlyEvidence.userApprovedDegradation`,
        `Role "${roleId}" cannot use verified-zero-write without explicit userApprovedDegradation: true`
      );
    }
    if (!isNonEmptyString(evidence.approvalRef)) {
      addError(
        errors,
        "READ_ONLY_APPROVAL_REF_MISSING",
        `${basePath}.readOnlyEvidence.approvalRef`,
        `Role "${roleId}" requires non-empty approvalRef for verified-zero-write`
      );
    }
    const hasBefore = isNonEmptyString(evidence.beforeFingerprint);
    const hasAfter = isNonEmptyString(evidence.afterFingerprint);
    if (!hasBefore) {
      addError(
        errors,
        "READ_ONLY_FINGERPRINT_MISSING",
        `${basePath}.readOnlyEvidence.beforeFingerprint`,
        `Role "${roleId}" requires non-empty beforeFingerprint`
      );
    }
    if (!hasAfter) {
      addError(
        errors,
        "READ_ONLY_FINGERPRINT_MISSING",
        `${basePath}.readOnlyEvidence.afterFingerprint`,
        `Role "${roleId}" requires non-empty afterFingerprint`
      );
    }
    if (hasBefore && hasAfter && evidence.beforeFingerprint !== evidence.afterFingerprint) {
      addError(
        errors,
        "READ_ONLY_FINGERPRINT_DRIFT",
        `${basePath}.readOnlyEvidence`,
        `Role "${roleId}" detected workspace/VCS fingerprint drift (before !== after); verdict must be invalidated`
      );
    }
  }
}

function validateLoops(ledger, errors) {
  const loops = ledger.loops;
  if (loops === undefined) {
    return {};
  }
  if (!isPlainObject(loops)) {
    addError(errors, "LOOPS_INVALID", "loops", "loops must be an object");
    return {};
  }

  for (const loopKey of ["requirements", "design", "code", "testCase", "qa", "release"]) {
    const loopState = loops[loopKey];
    if (loopState === undefined) {
      continue;
    }
    const basePath = `loops.${loopKey}`;
    if (!isPlainObject(loopState)) {
      addError(errors, "LOOP_INVALID", basePath, `${basePath} must be an object`);
      continue;
    }
    const isCodeReview = loopKey === "code";
    const limit = isCodeReview ? CODE_REVIEW_ROUND_LIMIT : 20;
    const maxRounds = loopState.maxRounds ?? (isCodeReview ? CODE_REVIEW_ROUND_LIMIT : 3);
    const validLimit = isIntInRange(maxRounds, 1, limit);
    if (!validLimit) {
      addError(errors, "LOOP_MAX_ROUNDS_INVALID", `${basePath}.maxRounds`, `maxRounds must be an integer between 1 and ${limit}`);
    }
    if (!Number.isInteger(loopState.validRounds) || loopState.validRounds < 0) {
      addError(errors, "LOOP_VALID_ROUNDS_INVALID", `${basePath}.validRounds`, "validRounds must be a non-negative integer");
    } else if (validLimit && loopState.validRounds > maxRounds) {
      addError(
        errors,
        "LOOP_ROUNDS_EXCEEDED",
        `${basePath}.validRounds`,
        `validRounds (${loopState.validRounds}) exceeds maxRounds (${maxRounds})`
      );
    }
    const stagnationCount = loopState.stagnationCount ?? 0;
    if (!Number.isInteger(stagnationCount) || stagnationCount < 0) {
      addError(errors, "LOOP_STAGNATION_INVALID", `${basePath}.stagnationCount`, "stagnationCount must be a non-negative integer");
    } else if (stagnationCount >= 2) {
      const progress = isCodeReview ? "substantive progress" : "blocker reduction";
      addError(
        errors,
        "LOOP_STAGNATION_REACHED",
        `${basePath}.stagnationCount`,
        `stagnationCount (${stagnationCount}) reached stop line (>= 2 consecutive rounds without ${progress})`
      );
    }
    if (!Array.isArray(loopState.openBlockers)) {
      addError(errors, "LOOP_OPEN_BLOCKERS_INVALID", `${basePath}.openBlockers`, "openBlockers must be an array");
    }
  }

  const defectReturn = loops.defectReturn;
  if (defectReturn !== undefined) {
    const basePath = "loops.defectReturn";
    if (!isPlainObject(defectReturn)) {
      addError(errors, "DEFECT_RETURN_INVALID", basePath, "loops.defectReturn must be an object");
    } else {
      const maxCycles = defectReturn.maxCycles ?? 2;
      if (!isIntInRange(maxCycles, 1, 10)) {
        addError(errors, "DEFECT_MAX_CYCLES_INVALID", `${basePath}.maxCycles`, "maxCycles must be an integer between 1 and 10");
      }
      if (!Number.isInteger(defectReturn.cycles) || defectReturn.cycles < 0) {
        addError(errors, "DEFECT_CYCLES_INVALID", `${basePath}.cycles`, "cycles must be a non-negative integer");
      } else if (isIntInRange(maxCycles, 1, 10)) {
        if (defectReturn.cycles > maxCycles) {
          addError(
            errors,
            "DEFECT_CYCLES_EXCEEDED",
            `${basePath}.cycles`,
            `defectReturn.cycles (${defectReturn.cycles}) exceeds maxCycles (${maxCycles})`
          );
        } else if (defectReturn.cycles === maxCycles && defectReturn.pendingReturn === true) {
          addError(
            errors,
            "DEFECT_CYCLES_EXCEEDED",
            `${basePath}.pendingReturn`,
            `defectReturn already reached maxCycles (${maxCycles}) and cannot start another return cycle without user escalation`
          );
        }
      }

      if (!Array.isArray(defectReturn.history)) {
        addError(errors, "DEFECT_HISTORY_INVALID", `${basePath}.history`, "defectReturn.history must be an array");
      } else {
        if (Number.isInteger(defectReturn.cycles) && defectReturn.history.length !== defectReturn.cycles) {
          addError(
            errors,
            "DEFECT_HISTORY_COUNT_MISMATCH",
            `${basePath}.history`,
            `defectReturn.history must contain exactly ${defectReturn.cycles} started batches`
          );
        }
        defectReturn.history.forEach((entry, index) => {
          const itemPath = `${basePath}.history[${index}]`;
          if (!isPlainObject(entry)) {
            addError(errors, "DEFECT_HISTORY_ITEM_INVALID", itemPath, "History item must be an object");
            return;
          }
          if (!Number.isInteger(entry.cycle) || entry.cycle < 1) {
            addError(errors, "DEFECT_HISTORY_CYCLE_INVALID", `${itemPath}.cycle`, "cycle must be a positive integer");
          }
          if (entry.source !== undefined && !DEFECT_RETURN_SOURCES.includes(entry.source)) {
            addError(
              errors,
              "DEFECT_HISTORY_SOURCE_INVALID",
              `${itemPath}.source`,
              `source must be one of: ${DEFECT_RETURN_SOURCES.join(", ")}`
            );
          }
          const defectSource = entry.source ?? "ut";
          if (defectSource === "ut" ? entry.fullRoundCompleted !== true : entry.fullRoundCompleted === false) {
            addError(
              errors,
              "DEFECT_RETURN_MID_UT_ABORT_FORBIDDEN",
              `${itemPath}.fullRoundCompleted`,
              "UT defect return requires completing the current round's planned cases on the fixed version first (fullRoundCompleted: true)"
            );
          }
          if (!Array.isArray(entry.failedCaseIds) || entry.failedCaseIds.length === 0 || !entry.failedCaseIds.every(isNonEmptyString)) {
            addError(
              errors,
              "DEFECT_HISTORY_FAILED_CASES_MISSING",
              `${itemPath}.failedCaseIds`,
              "failedCaseIds must be a non-empty array of case IDs"
            );
          }
          const isActive = entry.status === "active";
          if ((!isActive || entry.codeReviewRounds !== undefined) && !isIntInRange(entry.codeReviewRounds, 1, CODE_REVIEW_ROUND_LIMIT)) {
            addError(
              errors,
              "DEFECT_HISTORY_REVIEW_ROUNDS_INVALID",
              `${itemPath}.codeReviewRounds`,
              `codeReviewRounds must be an integer between 1 and ${CODE_REVIEW_ROUND_LIMIT}`
            );
          }
          if (isActive) {
            if (index !== defectReturn.history.length - 1) {
              addError(errors, "DEFECT_HISTORY_ACTIVE_ORDER_INVALID", `${itemPath}.status`, "Only the latest batch may be active");
            }
            return;
          }
          if (entry.status !== undefined && entry.status !== "completed") {
            addError(errors, "DEFECT_HISTORY_STATUS_INVALID", `${itemPath}.status`, 'Batch status must be "active" or "completed"');
          }
          const hasAffectedScope =
            isNonEmptyString(entry.affectedScope) ||
            (Array.isArray(entry.affectedScope) && entry.affectedScope.length > 0 && entry.affectedScope.every(isNonEmptyString));
          if (!hasAffectedScope) {
            addError(
              errors,
              "DEFECT_HISTORY_AFFECTED_SCOPE_MISSING",
              `${itemPath}.affectedScope`,
              "Developer must provide explicit non-empty affectedScope for defect return"
            );
          }
          if (entry.reviewerVerifiedScope !== true) {
            addError(
              errors,
              "DEFECT_HISTORY_SCOPE_UNVERIFIED",
              `${itemPath}.reviewerVerifiedScope`,
              "Code reviewer must verify affectedScope (reviewerVerifiedScope: true)"
            );
          }
          if (!isNonEmptyString(entry.retestSnapshot)) {
            addError(
              errors,
              "DEFECT_HISTORY_RETEST_SNAPSHOT_MISSING",
              `${itemPath}.retestSnapshot`,
              "retestSnapshot must be a non-empty string"
            );
          }
        });
      }
    }
  }

  return loops;
}

function requireRoleCompleted(roles, roleId, errors) {
  const roleRecord = roles[roleId];
  if (!isPlainObject(roleRecord) || roleRecord.status !== "completed") {
    addError(errors, "ROLE_NOT_COMPLETED", `roles.${roleId}`, `Role "${roleId}" must be recorded with status "completed"`);
  }
}

function requireExternalHumanCompleted(roles, roleId, errors, options = {}) {
  const roleRecord = roles[roleId];
  const validStatus = roleRecord?.status === "completed" || (options.allowActive && roleRecord?.status === "active");
  if (!isPlainObject(roleRecord) || !validStatus) {
    addError(errors, "ROLE_NOT_COMPLETED", `roles.${roleId}`, `Role "${roleId}" must be recorded with status "completed"`);
    return null;
  }
  if (roleRecord.actorType !== "external-human") {
    addError(
      errors,
      "EXTERNAL_HUMAN_REQUIRED",
      `roles.${roleId}.actorType`,
      `Role "${roleId}" must be backed by actorType "external-human"`
    );
    return null;
  }
  const principals = options.allowHandoffResponsibilities ? ownerPrincipals(roleRecord) : [roleRecord];
  for (const responsibility of options.responsibilities ?? []) {
    if (!principals.some((principal) =>
      Array.isArray(principal.responsibilities) && principal.responsibilities.includes(responsibility)
    )) {
      addError(
        errors,
        "ROLE_RESPONSIBILITY_MISSING",
        `roles.${roleId}.responsibilities`,
        `Role "${roleId}" must include responsibility "${responsibility}"`
      );
    }
  }
  return roleRecord;
}

function validateSignatory(signatory, roleRecord, responsibility, identity, fieldPath, errors) {
  const allowedResponsibilities = responsibility === "qa" || responsibility === "risk"
    ? ["qa", "risk"]
    : ["maintainer", "release", "product"];
  if (!isPlainObject(signatory)) {
    addError(errors, "SIGNATORY_MISSING", fieldPath, `${fieldPath} must be an owner identity snapshot`);
    return;
  }
  if (signatory.actorType !== "external-human") {
    addError(errors, "EXTERNAL_HUMAN_REQUIRED", `${fieldPath}.actorType`, `${fieldPath}.actorType must be "external-human"`);
  }
  if (!isNonEmptyString(signatory.verifiableIdentity)) {
    addError(
      errors,
      "ROLE_VERIFIABLE_IDENTITY_MISSING",
      `${fieldPath}.verifiableIdentity`,
      `${fieldPath}.verifiableIdentity must be a non-empty string`
    );
  }
  if (!validResponsibilities(signatory.responsibilities, allowedResponsibilities)) {
    addError(
      errors,
      "ROLE_RESPONSIBILITIES_INVALID",
      `${fieldPath}.responsibilities`,
      `${fieldPath}.responsibilities must be a unique array of valid owner responsibilities`
    );
  } else if (!signatory.responsibilities.includes(responsibility)) {
    addError(
      errors,
      "ROLE_RESPONSIBILITY_MISSING",
      `${fieldPath}.responsibilities`,
      `${fieldPath} must include responsibility "${responsibility}"`
    );
  }
  if (signatory.verifiableIdentity !== identity) {
    addError(
      errors,
      "SIGNATORY_IDENTITY_MISMATCH",
      `${fieldPath}.verifiableIdentity`,
      `${fieldPath}.verifiableIdentity must match the corresponding identity field`
    );
  }
  const matched = ownerPrincipals(roleRecord).some((principal) =>
    principal.actorType === signatory.actorType &&
    principal.verifiableIdentity === signatory.verifiableIdentity &&
    Array.isArray(principal.responsibilities) &&
    Array.isArray(signatory.responsibilities) &&
    signatory.responsibilities.every((item) => principal.responsibilities.includes(item))
  );
  if (!matched) {
    addError(
      errors,
      "SIGNATORY_NOT_IN_OWNER_CHAIN",
      fieldPath,
      `${fieldPath} must match a current or identity-handoff owner identity with responsibilities within that principal's scope`
    );
  }
}

function validateDecision(decision, expectedDecision, fieldPath, errors) {
  if (!isPlainObject(decision)) {
    addError(errors, "DECISION_MISSING", fieldPath, `${fieldPath} must be a structured decision snapshot`);
    return;
  }
  for (const [key, expectedValue] of Object.entries(expectedDecision)) {
    if (!isDeepStrictEqual(decision[key], expectedValue)) {
      addError(
        errors,
        "DECISION_MISMATCH",
        `${fieldPath}.${key}`,
        `${fieldPath}.${key} must match the corresponding decision fields and target version`
      );
    }
  }
}

function requireConfirmedGate(gates, gateName, expectedVersion, errors, options = {}) {
  const gateRecord = isPlainObject(gates) ? gates[gateName] : null;
  const basePath = `gates.${gateName}`;
  if (!isPlainObject(gateRecord)) {
    addError(errors, "GATE_MISSING", basePath, `Gate "${gateName}" record is required`);
    return;
  }
  if (!VALID_GATE_STATUSES.includes(gateRecord.status)) {
    addError(errors, "GATE_STATUS_INVALID", `${basePath}.status`, `Gate "${gateName}" has invalid status "${String(gateRecord.status)}"`);
    return;
  }
  const requiredStatus = options.requireConfirmed === false ? "pending" : "confirmed";
  if (gateRecord.status !== requiredStatus) {
    addError(errors, "GATE_NOT_CONFIRMED", `${basePath}.status`, `Gate "${gateName}" must be "${requiredStatus}" (got "${gateRecord.status}")`);
    return;
  }
  if (options.requireConfirmed === false) {
    if (!isNonEmptyString(gateRecord.targetVersion) || gateRecord.targetVersion !== expectedVersion) {
      addError(
        errors,
        "GATE_VERSION_MISMATCH",
        `${basePath}.targetVersion`,
        `Gate "${gateName}" targetVersion ("${String(gateRecord.targetVersion)}") must match version "${String(expectedVersion)}"`
      );
    }
    for (const staleKey of ["confirmedBy", "evidence", "signatory", "decision"]) {
      if (gateRecord[staleKey] !== undefined && gateRecord[staleKey] !== null) {
        addError(
          errors,
          "PENDING_GATE_CONFIRMATION_FORBIDDEN",
          `${basePath}.${staleKey}`,
          `Pending gate "${gateName}" must not retain confirmed ${staleKey}`
        );
      }
    }
    if (options.requireImplAuth && gateRecord.implementationAuthorized !== true) {
      addError(
        errors,
        "IMPLEMENTATION_AUTH_MISSING",
        `${basePath}.implementationAuthorized`,
        `Gate "${gateName}" requires explicit implementationAuthorized: true before coding`
      );
    }
    if (options.requireMergeAuth && gateRecord.mergeAuthorized !== true) {
      addError(
        errors,
        "MERGE_AUTH_MISSING",
        `${basePath}.mergeAuthorized`,
        `Gate "${gateName}" requires explicit mergeAuthorized: true before merging`
      );
    }
    return;
  }
  if (!isNonEmptyString(gateRecord.targetVersion) || gateRecord.targetVersion !== expectedVersion) {
    addError(
      errors,
      "GATE_VERSION_MISMATCH",
      `${basePath}.targetVersion`,
      `Gate "${gateName}" targetVersion ("${String(gateRecord.targetVersion)}") must match version "${String(expectedVersion)}"`
    );
  }
  if (!isNonEmptyString(gateRecord.confirmedBy)) {
    addError(errors, "GATE_CONFIRMED_BY_MISSING", `${basePath}.confirmedBy`, `Gate "${gateName}" requires non-empty confirmedBy`);
  } else if (
    Array.isArray(options.allowedConfirmedBy) &&
    !options.allowedConfirmedBy.includes(gateRecord.confirmedBy)
  ) {
    addError(
      errors,
      "GATE_CONFIRMED_BY_MISMATCH",
      `${basePath}.confirmedBy`,
      `Gate "${gateName}" confirmedBy must match the responsible owner's verifiableIdentity`
    );
  }
  if (!isNonEmptyString(gateRecord.evidence)) {
    addError(errors, "GATE_EVIDENCE_MISSING", `${basePath}.evidence`, `Gate "${gateName}" requires non-empty evidence`);
  }
  if (options.requireImplAuth && gateRecord.implementationAuthorized !== true) {
    addError(
      errors,
      "IMPLEMENTATION_AUTH_MISSING",
      `${basePath}.implementationAuthorized`,
      `Gate "${gateName}" requires explicit implementationAuthorized: true before coding`
    );
  }
  if (options.requireMergeAuth && gateRecord.mergeAuthorized !== true) {
    addError(
      errors,
      "MERGE_AUTH_MISSING",
      `${basePath}.mergeAuthorized`,
      `Gate "${gateName}" requires explicit mergeAuthorized: true before merging`
    );
  }
}

function checkGateA(ledger, context, errors) {
  if (context.mode === "lite") {
    addError(errors, "GATE_INVALID_FOR_MODE", "gates.A", 'Gate "A" is superseded by merged gate "AB" in lite mode');
    return;
  }
  if (!isNonEmptyString(context.versions.requirements)) {
    addError(errors, "VERSION_REQUIREMENTS_MISSING", "versions.requirements", "versions.requirements must be non-empty for gate A");
  }
  requireRoleCompleted(context.roles, "fr-requirements", errors);
  requireConfirmedGate(ledger.gates, "A", context.versions.requirements, errors, context.gateOptions);
}

function checkGateAB(ledger, context, errors) {
  if (context.mode !== "lite") {
    addError(errors, "GATE_INVALID_FOR_MODE", "gates.AB", 'Gate "AB" is only valid when meta.mode is "lite"');
    return;
  }
  if (!isNonEmptyString(context.versions.requirements)) {
    addError(errors, "VERSION_REQUIREMENTS_MISSING", "versions.requirements", "versions.requirements must be non-empty for gate AB");
  }
  requireRoleCompleted(context.roles, "fr-requirements", errors);
  requireConfirmedGate(ledger.gates, "AB", context.versions.requirements, errors, { ...context.gateOptions, requireImplAuth: true });
}

function checkGateB(ledger, context, errors) {
  if (context.mode === "lite") {
    addError(errors, "GATE_INVALID_FOR_MODE", "gates.B", 'Gate "B" is waived in lite mode; validate gate "AB" instead');
    return;
  }
  checkGateA(ledger, {
    ...context,
    gateOptions: { ...context.gateOptions, requireConfirmed: true },
  }, errors);
  if (!isNonEmptyString(context.versions.design)) {
    addError(errors, "VERSION_DESIGN_MISSING", "versions.design", "versions.design must be non-empty for gate B");
  }
  requireRoleCompleted(context.roles, "fr-designer", errors);
  requireRoleCompleted(context.roles, "fr-design-reviewer", errors);

  const designLoop = context.loops.design;
  if (!isPlainObject(designLoop) || !Number.isInteger(designLoop.validRounds) || designLoop.validRounds < 1) {
    addError(errors, "DESIGN_REVIEW_MISSING", "loops.design.validRounds", "Gate B requires at least 1 valid independent design review round");
  } else if (Array.isArray(designLoop.openBlockers) && designLoop.openBlockers.length > 0) {
    addError(errors, "DESIGN_BLOCKERS_OPEN", "loops.design.openBlockers", "Gate B cannot pass while design openBlockers is non-empty");
  }

  requireConfirmedGate(ledger.gates, "B", context.versions.design, errors, { ...context.gateOptions, requireImplAuth: true });
}

function devReviewRoleId(context, localId) {
  const flowId = `fr-${localId}`;
  return context.standalone && !Object.hasOwn(context.roles, flowId) ? localId : flowId;
}

function resolvedRoleId(context, localId) {
  return devReviewRoleId(context, localId);
}

function checkUtEntry(ledger, context, errors) {
  if (!context.standalone) {
    if (context.mode === "standard") {
      checkGateB(ledger, context, errors);
    } else if (context.mode === "lite") {
      checkGateAB(ledger, context, errors);
    }
  }

  const snapshot = context.versions.codeSnapshot;
  if (!isNonEmptyString(snapshot)) {
    addError(errors, "VERSION_CODE_SNAPSHOT_MISSING", "versions.codeSnapshot", "versions.codeSnapshot must be non-empty for ut-entry");
  }
  for (const localId of DEV_REVIEW_ROLES) {
    requireRoleCompleted(context.roles, devReviewRoleId(context, localId), errors);
  }

  const utEntry = ledger.utEntry;
  if (!isPlainObject(utEntry)) {
    addError(errors, "UT_ENTRY_MISSING", "utEntry", "ut-entry requires utEntry evidence object");
  } else {
    if (!isNonEmptyString(utEntry.codeSnapshot) || utEntry.codeSnapshot !== snapshot) {
      addError(
        errors,
        "UT_ENTRY_SNAPSHOT_MISMATCH",
        "utEntry.codeSnapshot",
        `utEntry.codeSnapshot ("${String(utEntry.codeSnapshot)}") must match versions.codeSnapshot ("${String(snapshot)}")`
      );
    }

    const selfTest = utEntry.devSelfTest;
    if (!isPlainObject(selfTest) || selfTest.passed !== true || selfTest.snapshot !== snapshot || !isNonEmptyString(selfTest.evidence)) {
      addError(
        errors,
        "UT_ENTRY_SELF_TEST_INVALID",
        "utEntry.devSelfTest",
        "utEntry.devSelfTest must be passed with matching snapshot and non-empty evidence"
      );
    }

    const diffSelfReview = utEntry.devDiffSelfReview;
    if (
      !isPlainObject(diffSelfReview) ||
      diffSelfReview.passed !== true ||
      diffSelfReview.snapshot !== snapshot ||
      !isNonEmptyString(diffSelfReview.evidence)
    ) {
      addError(
        errors,
        "UT_ENTRY_DIFF_REVIEW_INVALID",
        "utEntry.devDiffSelfReview",
        "utEntry.devDiffSelfReview must be passed with matching snapshot and non-empty evidence"
      );
    }

    const codeReview = utEntry.codeReview;
    if (
      !isPlainObject(codeReview) ||
      codeReview.passed !== true ||
      codeReview.snapshot !== snapshot ||
      codeReview.openBlockers !== 0 ||
      !isNonEmptyString(codeReview.evidence)
    ) {
      addError(
        errors,
        "UT_ENTRY_CODE_REVIEW_INVALID",
        "utEntry.codeReview",
        "utEntry.codeReview must be passed with matching snapshot, openBlockers: 0, and non-empty evidence"
      );
    }
  }

  const codeLoop = context.loops.code;
  if (!isPlainObject(codeLoop) || !Number.isInteger(codeLoop.validRounds) || codeLoop.validRounds < 1) {
    addError(errors, "CODE_REVIEW_MISSING", "loops.code.validRounds", "ut-entry requires at least 1 valid independent code review round");
  } else if (Array.isArray(codeLoop.openBlockers) && codeLoop.openBlockers.length > 0) {
    addError(errors, "CODE_BLOCKERS_OPEN", "loops.code.openBlockers", "ut-entry cannot pass while code openBlockers is non-empty");
  }
}

function checkGateC(ledger, context, errors) {
  checkUtEntry(ledger, {
    ...context,
    gateOptions: { ...context.gateOptions, requireConfirmed: true },
  }, errors);

  if (!isNonEmptyString(context.versions.testCases)) {
    addError(errors, "VERSION_TEST_CASES_MISSING", "versions.testCases", "versions.testCases must be non-empty for gate C");
  }
  if (context.versions.testCasesStatus === "pre-draft") {
    addError(
      errors,
      "TEST_CASES_PRE_DRAFT_NOT_ALLOWED",
      "versions.testCasesStatus",
      'Pre-draft test cases ("pre-draft") must be aligned to final codeSnapshot and promoted to "formal" before gate C'
    );
  } else if (context.versions.testCasesStatus !== "formal") {
    addError(errors, "TEST_CASES_FORMAL_REQUIRED", "versions.testCasesStatus", 'Gate C requires testCasesStatus "formal"');
  }
  requireRoleCompleted(context.roles, "fr-test-case-author", errors);
  requireRoleCompleted(context.roles, "fr-test-case-reviewer", errors);

  const testCaseLoop = context.loops.testCase;
  if (!isPlainObject(testCaseLoop) || !Number.isInteger(testCaseLoop.validRounds) || testCaseLoop.validRounds < 1) {
    addError(errors, "TEST_CASE_REVIEW_MISSING", "loops.testCase.validRounds", "Gate C requires at least 1 valid independent test case review round");
  } else if (Array.isArray(testCaseLoop.openBlockers) && testCaseLoop.openBlockers.length > 0) {
    addError(errors, "TEST_CASE_BLOCKERS_OPEN", "loops.testCase.openBlockers", "Gate C cannot pass while testCase openBlockers is non-empty");
  }

  requireConfirmedGate(ledger.gates, "C", context.versions.testCases, errors, context.gateOptions);
}

function checkQaHandoff(ledger, context, errors) {
  checkGateC(ledger, context, errors);
  const qaHandoff = ledger.qaHandoff;
  const executorRole = qaHandoff?.executorRole;
  if (executorRole === undefined) {
    requireRoleCompleted(context.roles, "fr-test-executor", errors);
  } else if (executorRole !== devReviewRoleId(context, "developer")) {
    addError(
      errors,
      "QA_EXECUTOR_ROLE_MISMATCH",
      "qaHandoff.executorRole",
      "executorRole must identify the developer bound at UT entry"
    );
  }

  if (!isNonEmptyString(context.versions.buildOrDevice)) {
    addError(errors, "VERSION_BUILD_OR_DEVICE_MISSING", "versions.buildOrDevice", "versions.buildOrDevice must be non-empty for qa-handoff");
  }

  const history = context.loops.defectReturn?.history;
  const latestEntry = Array.isArray(history) ? history.at(-1) : undefined;
  if (isPlainObject(latestEntry)) {
    if (latestEntry.status === "active") {
      addError(errors, "DEFECT_HISTORY_STILL_ACTIVE", "loops.defectReturn.history", "Complete the active batch before QA handoff");
    } else {
      if (latestEntry.retestSnapshot !== context.versions.codeSnapshot) {
        addError(
          errors,
          "DEFECT_RETEST_SNAPSHOT_MISMATCH",
          "loops.defectReturn.history",
          `Latest defect return retestSnapshot ("${String(latestEntry.retestSnapshot)}") must match current codeSnapshot ("${String(context.versions.codeSnapshot)}")`
        );
      }
      if (executorRole !== undefined &&
          (!isNonEmptyString(latestEntry.retestBuildOrDevice) ||
           latestEntry.retestBuildOrDevice !== context.versions.buildOrDevice)) {
        addError(
          errors,
          "DEFECT_RETEST_BUILD_MISMATCH",
          "loops.defectReturn.history",
          "Latest defect return retestBuildOrDevice must match current buildOrDevice"
        );
      }
    }
  }

  if (!isPlainObject(qaHandoff)) {
    addError(errors, "QA_HANDOFF_MISSING", "qaHandoff", "qa-handoff requires qaHandoff object");
    return;
  }
  if (qaHandoff.codeSnapshot !== context.versions.codeSnapshot) {
    addError(errors, "QA_HANDOFF_VERSION_MISMATCH", "qaHandoff.codeSnapshot", "qaHandoff.codeSnapshot must match versions.codeSnapshot");
  }
  if (qaHandoff.testCases !== context.versions.testCases) {
    addError(errors, "QA_HANDOFF_VERSION_MISMATCH", "qaHandoff.testCases", "qaHandoff.testCases must match versions.testCases");
  }
  if (qaHandoff.buildOrDevice !== context.versions.buildOrDevice) {
    addError(errors, "QA_HANDOFF_VERSION_MISMATCH", "qaHandoff.buildOrDevice", "qaHandoff.buildOrDevice must match versions.buildOrDevice");
  }
  if (qaHandoff.qaAccepted === true) {
    addError(errors, "QA_ACCEPTANCE_CLAIMED_BY_DEV", "qaHandoff.qaAccepted", "Developer UT handoff must never claim QA acceptance (qaAccepted must be false)");
  }

  const summary = qaHandoff.mandatorySummary;
  if (!isPlainObject(summary)) {
    addError(errors, "QA_SUMMARY_MISSING", "qaHandoff.mandatorySummary", "qaHandoff.mandatorySummary is required");
    return;
  }
  for (const counterKey of ["passed", "failed", "blocked", "notRun"]) {
    if (!Number.isInteger(summary[counterKey]) || summary[counterKey] < 0) {
      addError(
        errors,
        "QA_SUMMARY_INVALID",
        `qaHandoff.mandatorySummary.${counterKey}`,
        `mandatorySummary.${counterKey} must be a non-negative integer`
      );
    }
  }
  if (qaHandoff.readyForQa === true) {
    if (context.loops.defectReturn?.pendingReturn === true) {
      addError(errors, "DEFECT_RETURN_PENDING", "loops.defectReturn.pendingReturn", "Resolve the pending defect return before marking readyForQa");
    }
    if (summary.passed <= 0 || summary.failed > 0 || summary.blocked > 0 || summary.notRun > 0) {
      addError(
        errors,
        "QA_HANDOFF_INCOMPLETE_RESULTS",
        "qaHandoff.readyForQa",
        "readyForQa cannot be true while mandatory tests have failed/blocked/notRun items or zero passed items"
      );
    }
  }
}

function checkGateD(ledger, context, errors) {
  if (!context.standalone) {
    checkQaHandoff(ledger, {
      ...context,
      gateOptions: { ...context.gateOptions, requireConfirmed: true },
    }, errors);
  }

  if (!isNonEmptyString(context.versions.candidateBuild)) {
    addError(errors, "VERSION_CANDIDATE_BUILD_MISSING", "versions.candidateBuild", "versions.candidateBuild must be non-empty for gate D");
  }
  if (!isNonEmptyString(context.versions.codeSnapshot)) {
    addError(errors, "VERSION_CODE_SNAPSHOT_MISSING", "versions.codeSnapshot", "versions.codeSnapshot must be non-empty for gate D");
  }
  requireRoleCompleted(context.roles, resolvedRoleId(context, "qa-auditor"), errors);

  const qaAcceptance = ledger.qaAcceptance;
  if (!isPlainObject(qaAcceptance)) {
    addError(errors, "QA_ACCEPTANCE_MISSING", "qaAcceptance", "Gate D requires qaAcceptance object");
  } else {
    if (qaAcceptance.candidateBuild !== context.versions.candidateBuild) {
      addError(errors, "QA_ACCEPTANCE_VERSION_MISMATCH", "qaAcceptance.candidateBuild", "qaAcceptance.candidateBuild must match versions.candidateBuild");
    }
    if (qaAcceptance.codeSnapshot !== context.versions.codeSnapshot) {
      addError(errors, "QA_ACCEPTANCE_VERSION_MISMATCH", "qaAcceptance.codeSnapshot", "qaAcceptance.codeSnapshot must match versions.codeSnapshot");
    }
    if (typeof qaAcceptance.qaPassed !== "boolean") {
      addError(errors, "QA_PASSED_INVALID", "qaAcceptance.qaPassed", "qaAcceptance.qaPassed must be a boolean");
    }

    const summary = qaAcceptance.qaSummary;
    if (!isPlainObject(summary)) {
      addError(errors, "QA_ACCEPTANCE_SUMMARY_MISSING", "qaAcceptance.qaSummary", "qaAcceptance.qaSummary is required");
    } else {
      for (const counterKey of ["passed", "failed", "blocked", "notRun"]) {
        if (!Number.isInteger(summary[counterKey]) || summary[counterKey] < 0) {
          addError(
            errors,
            "QA_ACCEPTANCE_SUMMARY_INVALID",
            `qaAcceptance.qaSummary.${counterKey}`,
            `qaSummary.${counterKey} must be a non-negative integer`
          );
        }
      }
      if (context.gateOptions.requireConfirmed !== false) {
        if (summary.passed <= 0 || summary.failed > 0 || summary.blocked > 0 || summary.notRun > 0) {
          addError(
            errors,
            "QA_ACCEPTANCE_INCOMPLETE_RESULTS",
            "qaAcceptance.qaSummary",
            "Gate D confirmation requires passed > 0 and zero failed/blocked/notRun items"
          );
        }
      }
    }

    if (!Array.isArray(qaAcceptance.specialChecks)) {
      addError(errors, "QA_SPECIAL_CHECKS_INVALID", "qaAcceptance.specialChecks", "qaAcceptance.specialChecks must be an array");
    } else {
      qaAcceptance.specialChecks.forEach((checkItem, index) => {
        const itemPath = `qaAcceptance.specialChecks[${index}]`;
        if (!isPlainObject(checkItem)) {
          addError(errors, "QA_SPECIAL_CHECKS_INVALID", itemPath, "specialChecks item must be an object");
          return;
        }
        if (!isNonEmptyString(checkItem.type)) {
          addError(errors, "QA_SPECIAL_CHECKS_INVALID", `${itemPath}.type`, "special check type must be a non-empty string");
        }
        if (typeof checkItem.required !== "boolean") {
          addError(errors, "QA_SPECIAL_CHECKS_INVALID", `${itemPath}.required`, "special check required must be a boolean");
        }
        if (!SPECIAL_CHECK_STATUSES.includes(checkItem.status)) {
          addError(
            errors,
            "QA_SPECIAL_CHECKS_INVALID",
            `${itemPath}.status`,
            `special check status must be one of: ${SPECIAL_CHECK_STATUSES.join(", ")}`
          );
        }
        if ((checkItem.status === "passed" || checkItem.status === "waived") && !isNonEmptyString(checkItem.evidence)) {
          addError(errors, "QA_SPECIAL_CHECK_EVIDENCE_MISSING", `${itemPath}.evidence`, "passed or waived special check requires non-empty evidence");
        }
        if (context.gateOptions.requireConfirmed !== false && checkItem.required === true && checkItem.status !== "passed") {
          addError(errors, "QA_SPECIAL_CHECK_INCOMPLETE", `${itemPath}.status`, `Required special check "${String(checkItem.type)}" must be passed before gate D`);
        }
      });
    }

    const riskAcceptanceKeys = ["riskAcceptedBy", "riskAcceptanceSignatory", "riskAcceptanceEvidence", "riskAcceptanceDecision"];
    const hasRiskAcceptanceRecord = riskAcceptanceKeys.some(
      (key) => qaAcceptance[key] !== undefined && qaAcceptance[key] !== null
    );
    let residualRisksValid = true;
    if (qaAcceptance.residualRisks !== undefined) {
      if (!Array.isArray(qaAcceptance.residualRisks) || !qaAcceptance.residualRisks.every(isNonEmptyString)) {
        residualRisksValid = false;
        addError(errors, "QA_RESIDUAL_RISKS_INVALID", "qaAcceptance.residualRisks", "residualRisks must be an array of non-empty strings");
      }
    }
    if (residualRisksValid) {
      const hasResidualRisks = Array.isArray(qaAcceptance.residualRisks) && qaAcceptance.residualRisks.length > 0;
      if (!hasResidualRisks) {
        for (const staleKey of riskAcceptanceKeys) {
          if (qaAcceptance[staleKey] !== undefined && qaAcceptance[staleKey] !== null) {
            addError(
              errors,
              "QA_STALE_RISK_ACCEPTANCE",
              `qaAcceptance.${staleKey}`,
              `Stale ${staleKey} is forbidden when residualRisks is empty or omitted`
            );
          }
        }
      } else if (context.gateOptions.requireConfirmed !== false || hasRiskAcceptanceRecord) {
        const qaOwner = context.roles[resolvedRoleId(context, "qa-owner")];
        if (!isNonEmptyString(qaAcceptance.riskAcceptedBy)) {
          addError(
            errors,
            "QA_RESIDUAL_RISK_UNACCEPTED",
            "qaAcceptance.riskAcceptedBy",
            "Non-empty residualRisks requires explicit riskAcceptedBy owner"
          );
        }
        validateSignatory(
          qaAcceptance.riskAcceptanceSignatory,
          qaOwner,
          "risk",
          qaAcceptance.riskAcceptedBy,
          "qaAcceptance.riskAcceptanceSignatory",
          errors
        );
        validateDecision(
          qaAcceptance.riskAcceptanceDecision,
          {
            candidateBuild: context.versions.candidateBuild,
            residualRisks: qaAcceptance.residualRisks,
            riskAcceptedBy: qaAcceptance.riskAcceptedBy,
            riskAcceptanceEvidence: qaAcceptance.riskAcceptanceEvidence,
            signatory: qaAcceptance.riskAcceptanceSignatory,
          },
          "qaAcceptance.riskAcceptanceDecision",
          errors
        );
        if (!isNonEmptyString(qaAcceptance.riskAcceptanceEvidence)) {
          addError(
            errors,
            "QA_RISK_ACCEPTANCE_EVIDENCE_MISSING",
            "qaAcceptance.riskAcceptanceEvidence",
            "Non-empty residualRisks requires non-empty riskAcceptanceEvidence"
          );
        }
      }
    }

    if (context.gateOptions.requireConfirmed !== false && qaAcceptance.qaPassed !== true) {
      addError(errors, "QA_ACCEPTANCE_NOT_PASSED", "qaAcceptance.qaPassed", "Gate D confirmation requires qaAcceptance.qaPassed: true");
    }
  }

  const qaOwner = context.roles[resolvedRoleId(context, "qa-owner")];
  if (context.gateOptions.requireConfirmed !== false) {
    requireExternalHumanCompleted(context.roles, resolvedRoleId(context, "qa-owner"), errors);
    validateSignatory(
      ledger.gates?.D?.signatory,
      qaOwner,
      "qa",
      ledger.gates?.D?.confirmedBy,
      "gates.D.signatory",
      errors
    );
    validateDecision(
      ledger.gates?.D?.decision,
      {
        candidateBuild: context.versions.candidateBuild,
        confirmedBy: ledger.gates?.D?.confirmedBy,
        evidence: ledger.gates?.D?.evidence,
        signatory: ledger.gates?.D?.signatory,
      },
      "gates.D.decision",
      errors
    );
    const history = context.loops.defectReturn?.history;
    const latestEntry = Array.isArray(history) ? history.at(-1) : undefined;
    if (isPlainObject(latestEntry) && latestEntry.status === "active") {
      addError(errors, "DEFECT_HISTORY_STILL_ACTIVE", "loops.defectReturn.history", "Complete the active defect batch before gate D");
    }
    if (context.loops.defectReturn?.pendingReturn === true) {
      addError(errors, "DEFECT_RETURN_PENDING", "loops.defectReturn.pendingReturn", "Resolve the pending defect return before gate D");
    }
    const qaLoop = context.loops.qa;
    if (isPlainObject(qaLoop) && Array.isArray(qaLoop.openBlockers) && qaLoop.openBlockers.length > 0) {
      addError(errors, "QA_BLOCKERS_OPEN", "loops.qa.openBlockers", "Gate D cannot pass while qa openBlockers is non-empty");
    }
  }

  requireConfirmedGate(ledger.gates, "D", context.versions.candidateBuild, errors, {
    ...context.gateOptions,
  });
}

function checkGateE(ledger, context, errors) {
  if (!context.standalone) {
    checkGateD(ledger, {
      ...context,
      gateOptions: { ...context.gateOptions, requireConfirmed: true },
    }, errors);
  }

  if (!isNonEmptyString(context.versions.candidateBuild)) {
    addError(errors, "VERSION_CANDIDATE_BUILD_MISSING", "versions.candidateBuild", "versions.candidateBuild must be non-empty for gate E");
  }
  if (!isNonEmptyString(context.versions.codeSnapshot)) {
    addError(errors, "VERSION_CODE_SNAPSHOT_MISSING", "versions.codeSnapshot", "versions.codeSnapshot must be non-empty for gate E");
  }
  requireRoleCompleted(context.roles, resolvedRoleId(context, "release-auditor"), errors);

  const mergeLanding = ledger.mergeLanding;
  if (!isPlainObject(mergeLanding)) {
    addError(errors, "MERGE_LANDING_MISSING", "mergeLanding", "Gate E requires mergeLanding object");
  } else {
    if (mergeLanding.candidateBuild !== context.versions.candidateBuild) {
      addError(errors, "MERGE_LANDING_VERSION_MISMATCH", "mergeLanding.candidateBuild", "mergeLanding.candidateBuild must match versions.candidateBuild");
    }
    if (mergeLanding.codeSnapshot !== context.versions.codeSnapshot) {
      addError(errors, "MERGE_LANDING_VERSION_MISMATCH", "mergeLanding.codeSnapshot", "mergeLanding.codeSnapshot must match versions.codeSnapshot");
    }
    if (mergeLanding.diffVerified !== true) {
      addError(errors, "MERGE_DIFF_UNVERIFIED", "mergeLanding.diffVerified", "Pending merge diff must be verified against the approved snapshot (diffVerified: true)");
    }
    if (!isNonEmptyString(mergeLanding.diffEvidence)) {
      addError(errors, "MERGE_DIFF_EVIDENCE_MISSING", "mergeLanding.diffEvidence", "mergeLanding.diffEvidence must be a non-empty string");
    }
    if (context.gateOptions.requireConfirmed !== false) {
      if (!isNonEmptyString(context.versions.mergedRevision)) {
        addError(errors, "VERSION_MERGED_REVISION_MISSING", "versions.mergedRevision", "versions.mergedRevision must be non-empty for confirmed gate E");
      } else if (mergeLanding.mergedRevision !== context.versions.mergedRevision) {
        addError(errors, "MERGE_REVISION_MISMATCH", "mergeLanding.mergedRevision", "mergeLanding.mergedRevision must match versions.mergedRevision");
      }
      const integration = mergeLanding.integrationCheck;
      if (!isPlainObject(integration) || integration.passed !== true || !isNonEmptyString(integration.evidence)) {
        addError(
          errors,
          "MERGE_INTEGRATION_CHECK_INVALID",
          "mergeLanding.integrationCheck",
          "Confirmed gate E requires mergeLanding.integrationCheck with passed: true and non-empty evidence"
        );
      }
    }
  }

  const releaseOwner = context.roles[resolvedRoleId(context, "release-owner")];
  if (context.gateOptions.requireConfirmed !== false) {
    requireExternalHumanCompleted(
      context.roles,
      resolvedRoleId(context, "release-owner"),
      errors,
      { allowActive: true }
    );
    validateSignatory(
      ledger.gates?.E?.signatory,
      releaseOwner,
      "maintainer",
      ledger.gates?.E?.confirmedBy,
      "gates.E.signatory",
      errors
    );
    validateDecision(
      ledger.gates?.E?.decision,
      {
        candidateBuild: context.versions.candidateBuild,
        confirmedBy: ledger.gates?.E?.confirmedBy,
        evidence: ledger.gates?.E?.evidence,
        signatory: ledger.gates?.E?.signatory,
      },
      "gates.E.decision",
      errors
    );
    const releaseLoop = context.loops.release;
    if (isPlainObject(releaseLoop) && Array.isArray(releaseLoop.openBlockers) && releaseLoop.openBlockers.length > 0) {
      addError(errors, "RELEASE_BLOCKERS_OPEN", "loops.release.openBlockers", "Gate E cannot pass while release openBlockers is non-empty");
    }
  }

  requireConfirmedGate(ledger.gates, "E", context.versions.candidateBuild, errors, {
    ...context.gateOptions,
    requireMergeAuth: true,
  });
}

function checkGateF(ledger, context, errors) {
  checkGateE(ledger, {
    ...context,
    gateOptions: { ...context.gateOptions, requireConfirmed: true },
  }, errors);

  if (!isNonEmptyString(context.versions.releaseVersion)) {
    addError(errors, "VERSION_RELEASE_MISSING", "versions.releaseVersion", "versions.releaseVersion must be non-empty for gate F");
  }
  requireRoleCompleted(context.roles, resolvedRoleId(context, "release-auditor"), errors);

  const releaseLanding = ledger.releaseLanding;
  if (!isPlainObject(releaseLanding)) {
    addError(errors, "RELEASE_LANDING_MISSING", "releaseLanding", "Gate F requires releaseLanding object");
  } else {
    if (releaseLanding.releaseVersion !== context.versions.releaseVersion) {
      addError(errors, "RELEASE_VERSION_MISMATCH", "releaseLanding.releaseVersion", "releaseLanding.releaseVersion must match versions.releaseVersion");
    }
    if (!isNonEmptyString(releaseLanding.mergedRevision)) {
      addError(
        errors,
        "RELEASE_MERGED_REVISION_MISSING",
        "releaseLanding.mergedRevision",
        "releaseLanding.mergedRevision must be non-empty for gate F"
      );
    } else if (
      releaseLanding.mergedRevision !== context.versions.mergedRevision ||
      releaseLanding.mergedRevision !== ledger.mergeLanding?.mergedRevision
    ) {
      addError(
        errors,
        "RELEASE_MERGED_REVISION_MISMATCH",
        "releaseLanding.mergedRevision",
        "releaseLanding.mergedRevision must match versions.mergedRevision and mergeLanding.mergedRevision"
      );
    }
    if (!DELIVERY_MODES.includes(releaseLanding.deliveryMode)) {
      addError(
        errors,
        "RELEASE_DELIVERY_MODE_INVALID",
        "releaseLanding.deliveryMode",
        `deliveryMode must be one of: ${DELIVERY_MODES.join(", ")}`
      );
    }
    if (releaseLanding.rollbackReady !== true) {
      addError(errors, "RELEASE_ROLLBACK_NOT_READY", "releaseLanding.rollbackReady", "releaseLanding.rollbackReady must be true before release");
    }
    if (!isNonEmptyString(releaseLanding.rollbackPlanEvidence)) {
      addError(errors, "RELEASE_ROLLBACK_EVIDENCE_MISSING", "releaseLanding.rollbackPlanEvidence", "releaseLanding.rollbackPlanEvidence must be a non-empty string");
    }
    for (const flagKey of ["rollbackTriggered", "releaseAccepted", "businessAccepted", "closed"]) {
      if (typeof releaseLanding[flagKey] !== "boolean") {
        addError(errors, "RELEASE_FLAG_INVALID", `releaseLanding.${flagKey}`, `releaseLanding.${flagKey} must be a boolean`);
      }
    }
    if (
      releaseLanding.rollbackTriggered === true &&
      (releaseLanding.releaseAccepted === true || releaseLanding.businessAccepted === true || releaseLanding.closed === true)
    ) {
      addError(
        errors,
        "RELEASE_ROLLBACK_CONFLICT",
        "releaseLanding.rollbackTriggered",
        "Cannot mark releaseAccepted, businessAccepted, or closed true when rollbackTriggered is true"
      );
    }
    if (releaseLanding.closed === true && (releaseLanding.releaseAccepted !== true || releaseLanding.businessAccepted !== true)) {
      addError(
        errors,
        "RELEASE_CLOSED_WITHOUT_BIZ_ACCEPTANCE",
        "releaseLanding.closed",
        "FR cannot be closed until both releaseAccepted and businessAccepted are true"
      );
    }
    const bizAcceptanceKeys = ["businessAcceptanceEvidence", "businessAcceptanceSignatory", "businessAcceptanceDecision"];
    if (releaseLanding.businessAccepted === true || releaseLanding.closed === true) {
      if (!isNonEmptyString(releaseLanding.businessAcceptanceEvidence)) {
        addError(
          errors,
          "BUSINESS_ACCEPTANCE_EVIDENCE_MISSING",
          "releaseLanding.businessAcceptanceEvidence",
          "businessAccepted/closed: true requires non-empty businessAcceptanceEvidence"
        );
      }
      validateSignatory(
        releaseLanding.businessAcceptanceSignatory,
        context.roles[resolvedRoleId(context, "release-owner")],
        "product",
        releaseLanding.businessAcceptanceSignatory?.verifiableIdentity,
        "releaseLanding.businessAcceptanceSignatory",
        errors
      );
      validateDecision(
        releaseLanding.businessAcceptanceDecision,
        {
          releaseVersion: context.versions.releaseVersion,
          mergedRevision: context.versions.mergedRevision,
          businessAcceptedBy: releaseLanding.businessAcceptanceSignatory?.verifiableIdentity,
          businessAcceptanceEvidence: releaseLanding.businessAcceptanceEvidence,
          signatory: releaseLanding.businessAcceptanceSignatory,
        },
        "releaseLanding.businessAcceptanceDecision",
        errors
      );
    } else if (releaseLanding.businessAccepted === false && releaseLanding.closed === false) {
      for (const staleKey of bizAcceptanceKeys) {
        if (releaseLanding[staleKey] !== undefined && releaseLanding[staleKey] !== null) {
          addError(
            errors,
            context.gateOptions.requireConfirmed === false
              ? "PENDING_RELEASE_ACCEPTANCE_FORBIDDEN"
              : "RELEASE_STALE_BUSINESS_ACCEPTANCE",
            `releaseLanding.${staleKey}`,
            `Stale ${staleKey} is forbidden when businessAccepted and closed are false`
          );
        }
      }
    }
    if (
      context.gateOptions.requireConfirmed === false &&
      (releaseLanding.releaseAccepted === true || releaseLanding.businessAccepted === true || releaseLanding.closed === true)
    ) {
      addError(
        errors,
        "PENDING_RELEASE_ACCEPTANCE_FORBIDDEN",
        "releaseLanding",
        "Pending gate F requires releaseAccepted, businessAccepted and closed to be false"
      );
    }
    if (context.gateOptions.requireConfirmed !== false) {
      if (releaseLanding.rollbackTriggered === true) {
        addError(errors, "RELEASE_ROLLBACK_TRIGGERED", "releaseLanding.rollbackTriggered", "Gate F cannot pass after rollbackTriggered is true");
      }
      if (releaseLanding.releaseAccepted !== true) {
        addError(errors, "RELEASE_NOT_ACCEPTED", "releaseLanding.releaseAccepted", "Confirmed gate F requires releaseLanding.releaseAccepted: true");
      }
      if (!isNonEmptyString(releaseLanding.canaryEvidence)) {
        addError(errors, "RELEASE_CANARY_EVIDENCE_MISSING", "releaseLanding.canaryEvidence", "Confirmed gate F requires non-empty canaryEvidence");
      }
    }
  }

  const releaseOwner = context.roles[resolvedRoleId(context, "release-owner")];
  if (context.gateOptions.requireConfirmed !== false) {
    if (isPlainObject(releaseLanding) && releaseLanding.closed === true) {
      requireExternalHumanCompleted(
        context.roles,
        resolvedRoleId(context, "release-owner"),
        errors
      );
    }
    validateSignatory(
      ledger.gates?.F?.signatory,
      releaseOwner,
      "release",
      ledger.gates?.F?.confirmedBy,
      "gates.F.signatory",
      errors
    );
    validateDecision(
      ledger.gates?.F?.decision,
      {
        releaseVersion: context.versions.releaseVersion,
        mergedRevision: context.versions.mergedRevision,
        confirmedBy: ledger.gates?.F?.confirmedBy,
        evidence: ledger.gates?.F?.evidence,
        signatory: ledger.gates?.F?.signatory,
      },
      "gates.F.decision",
      errors
    );
  }
  if (context.gateOptions.requireConfirmed !== false) {
    const releaseLoop = context.loops.release;
    if (isPlainObject(releaseLoop) && Array.isArray(releaseLoop.openBlockers) && releaseLoop.openBlockers.length > 0) {
      addError(errors, "RELEASE_BLOCKERS_OPEN", "loops.release.openBlockers", "Gate F cannot pass while release openBlockers is non-empty");
    }
  }

  requireConfirmedGate(ledger.gates, "F", context.versions.releaseVersion, errors, {
    ...context.gateOptions,
    allowedConfirmedBy: allowedReleaseGateFIdentities(releaseOwner),
  });
}

function validateLedger(ledger, options = {}) {
  const gate = options.gate;
  const errors = [];
  const warnings = [];

  if (!VALID_GATES.includes(gate)) {
    addError(errors, "INVALID_TARGET_GATE", "gate", `Target gate must be one of: ${VALID_GATES.join(", ")}`);
    return { ok: false, gate: gate ?? null, errors, warnings };
  }
  if (options.requireConfirmed === false && !PENDING_GATES.includes(gate)) {
    addError(errors, "PENDING_OPTION_UNSUPPORTED", "requireConfirmed", "Pending snapshots are only supported for gates A, B, AB, C, D, E, and F");
    return { ok: false, gate, errors, warnings };
  }
  if (!isPlainObject(ledger)) {
    addError(errors, "LEDGER_INVALID", "$", "Ledger payload must be a JSON object");
    return { ok: false, gate, errors, warnings };
  }

  const standalone = Boolean(options.standalone || ledger.meta?.standalone === true);
  const mode = validateMeta(ledger, standalone && STANDALONE_OPTIONAL_META_GATES.includes(gate), errors);
  const versions = validateVersions(ledger, errors);
  const roles = validateRoles(ledger, standalone, errors);
  const loops = validateLoops(ledger, errors);
  const context = {
    mode,
    standalone,
    versions,
    roles,
    loops,
    gateOptions: { requireConfirmed: options.requireConfirmed !== false },
  };

  if (gate === "A") {
    checkGateA(ledger, context, errors);
  } else if (gate === "B") {
    checkGateB(ledger, context, errors);
  } else if (gate === "AB") {
    checkGateAB(ledger, context, errors);
  } else if (gate === "ut-entry") {
    checkUtEntry(ledger, context, errors);
  } else if (gate === "C") {
    checkGateC(ledger, context, errors);
  } else if (gate === "qa-handoff") {
    checkQaHandoff(ledger, context, errors);
  } else if (gate === "D") {
    checkGateD(ledger, context, errors);
  } else if (gate === "E") {
    checkGateE(ledger, context, errors);
  } else if (gate === "F") {
    checkGateF(ledger, context, errors);
  }

  return { ok: errors.length === 0, gate, errors, warnings };
}

function parseCliArgs(argv) {
  let gate = null;
  let standalone = false;
  let requireConfirmed = true;
  let inputPath = null;

  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (token === "--gate") {
      gate = argv[index + 1] ?? null;
      index += 1;
    } else if (token.startsWith("--gate=")) {
      gate = token.slice("--gate=".length);
    } else if (token === "--standalone") {
      standalone = true;
    } else if (token === "--pending") {
      requireConfirmed = false;
    } else if (token === "--help" || token === "-h") {
      return { help: true };
    } else if (!inputPath) {
      inputPath = token;
    } else {
      return { error: `Unexpected argument: ${token}` };
    }
  }

  if (!gate || !inputPath) {
    return { error: "Usage: node scripts/validate-ledger.cjs --gate <A|B|AB|ut-entry|C|qa-handoff|D|E|F> <ledger.json | -> [--standalone] [--pending]" };
  }
  return { gate, standalone, requireConfirmed, inputPath };
}

function runCli(argv) {
  const parsed = parseCliArgs(argv);
  if (parsed.help) {
    console.log("Usage: node scripts/validate-ledger.cjs --gate <A|B|AB|ut-entry|C|qa-handoff|D|E|F> <ledger.json | -> [--standalone] [--pending]");
    process.exit(0);
  }
  if (parsed.error) {
    console.error(parsed.error);
    process.exit(2);
  }

  let rawText;
  try {
    rawText = parsed.inputPath === "-" ? fs.readFileSync(0, "utf8") : fs.readFileSync(parsed.inputPath, "utf8");
  } catch (readError) {
    console.error(`Failed to read ledger input: ${readError.message}`);
    process.exit(2);
  }

  let ledger;
  try {
    ledger = JSON.parse(rawText);
  } catch (parseError) {
    console.error(`Failed to parse JSON: ${parseError.message}`);
    process.exit(2);
  }

  const result = validateLedger(ledger, {
    gate: parsed.gate,
    standalone: parsed.standalone,
    requireConfirmed: parsed.requireConfirmed,
  });
  console.log(JSON.stringify(result, null, 2));
  process.exit(result.ok ? 0 : 1);
}

if (require.main === module) {
  runCli(process.argv.slice(2));
}

module.exports = {
  validateLedger,
  VALID_GATES,
  LOGICAL_ROLES,
  READ_ONLY_ROLES,
  LITE_REDLINE_KEYS,
};
