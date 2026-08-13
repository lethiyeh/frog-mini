const assert = require("assert")
const identityModel = require("../../miniprogram/pkg/base/services/profile-identity-model")

const partnerSubject = { subjectType: "entity", subjectId: "ENT-1" }
const guestSubject = { subjectType: "guest", subjectId: "GUEST-1", guestId: "GUEST-1", subjectName: "小蛙" }
const personalSubject = { subjectType: "personal", subjectId: "FC-1" }

const partner = identityModel.resolveSelfProfileIdentity({
  activeSubject: partnerSubject,
  fcId: "FC-1",
  guestId: "GUEST-1",
  guestName: "操作人",
  guestSubject
})
assert.strictEqual(partner.mode, "partner")
assert.strictEqual(partner.activeSubject, partnerSubject)
assert.strictEqual(partner.shouldPersistGuestSubject, false)

const ordinary = identityModel.resolveSelfProfileIdentity({
  activeSubject: personalSubject,
  guestId: "GUEST-1",
  guestName: "小蛙",
  guestSubject
})
assert.strictEqual(ordinary.mode, "ordinary")
assert.strictEqual(ordinary.activeSubject, guestSubject)
assert.strictEqual(ordinary.shouldPersistGuestSubject, true)

const storedGuestWinsBeforeFc = identityModel.resolveSelfProfileIdentity({
  activeSubject: guestSubject,
  fcId: "FC-1",
  guestId: "",
  guestName: "备用名"
})
assert.strictEqual(storedGuestWinsBeforeFc.mode, "ordinary")
assert.strictEqual(storedGuestWinsBeforeFc.guestId, "GUEST-1")
assert.strictEqual(storedGuestWinsBeforeFc.guestName, "小蛙")

const fc = identityModel.resolveSelfProfileIdentity({
  activeSubject: personalSubject,
  fcId: " FC-1 ",
  guestId: "GUEST-1",
  guestName: "昵称"
})
assert.strictEqual(fc.mode, "fc")
assert.strictEqual(fc.fcId, "FC-1")
assert.strictEqual(fc.shouldPersistGuestSubject, false)

const visitor = identityModel.resolveSelfProfileIdentity({ guestName: "" })
assert.deepStrictEqual(visitor, {
  mode: "visitor",
  activeSubject: null,
  fcId: "",
  guestId: "",
  guestName: "普通用户",
  shouldPersistGuestSubject: false
})

assert.strictEqual(identityModel.isPartnerSubject({ subjectType: "store" }), true)
assert.strictEqual(identityModel.isPartnerSubject({ subjectType: "personal" }), false)

const noEntitySwitch = identityModel.resolveIdentitySwitchState({
  subject: personalSubject,
  partnerStatus: "approved",
  canSwitchToEntity: false
})
assert.strictEqual(noEntitySwitch.visible, false)
assert.strictEqual(noEntitySwitch.action, "")

const entitySwitch = identityModel.resolveIdentitySwitchState({
  subject: personalSubject,
  canSwitchToEntity: true
})
assert.strictEqual(entitySwitch.visible, true)
assert.strictEqual(entitySwitch.action, "switchToPartner")
assert.strictEqual(entitySwitch.status, "pending")

const partnerSwitch = identityModel.resolveIdentitySwitchState({
  subject: partnerSubject,
  partnerStatus: "approved"
})
assert.strictEqual(partnerSwitch.label, "切换到个人版")
assert.strictEqual(partnerSwitch.action, "switchToPersonal")

assert.deepStrictEqual(identityModel.buildIdentitySwitchPatch(entitySwitch), {
  identitySwitchLabel: entitySwitch.label,
  showIdentitySwitch: true,
  partnerTopButtonAction: "switchToPartner",
  partnerQualificationStatus: "pending"
})

assert.deepStrictEqual(identityModel.buildEntitySwitchAvailabilityPatch({ mode: "empty" }), {
  identitySwitchLabel: "",
  showIdentitySwitch: false,
  partnerTopButtonAction: "",
  partnerQualificationStatus: "",
  partnerQualificationStatusText: ""
})
const fallbackPatch = identityModel.buildEntitySwitchAvailabilityPatch({
  mode: "fallback",
  state: entitySwitch,
  status: "approved"
})
assert.strictEqual(fallbackPatch.identitySwitchLabel, "切换到企业版")
assert.strictEqual(fallbackPatch.showIdentitySwitch, true)
assert.strictEqual(fallbackPatch.partnerQualificationStatus, "approved")
const forcedEntityPatch = identityModel.buildEntitySwitchAvailabilityPatch({
  mode: "entity",
  state: { action: "switchToPartner" },
  status: "pending"
})
assert.strictEqual(forcedEntityPatch.showIdentitySwitch, true)
assert.strictEqual(forcedEntityPatch.identitySwitchLabel, "切换到企业版")

const ordinaryPatch = identityModel.buildActiveSubjectViewPatch({
  activeSubject: guestSubject,
  subjectOptions: [guestSubject],
  nickname: "小蛙",
  isOrdinaryUser: true,
  identitySwitchState: noEntitySwitch,
  previousActiveSubject: personalSubject,
  previousActiveProfileTab: "info",
  existingSwitch: {
    label: "切换到企业版",
    visible: true,
    action: "switchToPartner",
    status: "pending"
  }
})
assert.strictEqual(ordinaryPatch.activeSubject, guestSubject)
assert.strictEqual(ordinaryPatch.currentRoleLabel, "普通用户")
assert.strictEqual(ordinaryPatch.currentSubjectDisplayName, "小蛙")
assert.strictEqual(ordinaryPatch.showOpcPassport, false)
assert.strictEqual(ordinaryPatch.partnerTopButtonAction, "switchToPartner")
assert.strictEqual(ordinaryPatch.partnerQualificationStatusText, "")

const fcPatch = identityModel.buildActiveSubjectViewPatch({
  activeSubject: personalSubject,
  subjectOptions: [personalSubject],
  nickname: "猎人",
  hasFcId: true,
  identitySwitchState: entitySwitch,
  previousActiveSubject: personalSubject,
  previousActiveProfileTab: "treasure"
})
assert.strictEqual(fcPatch.currentRoleLabel, "OPC")
assert.strictEqual(fcPatch.currentSubjectDisplayName, "猎人")
assert.strictEqual(fcPatch.showOpcPassport, true)
assert.strictEqual(fcPatch.partnerTopButtonAction, "switchToPartner")

const partnerPatch = identityModel.buildActiveSubjectViewPatch({
  activeSubject: partnerSubject,
  subjectOptions: [partnerSubject, guestSubject],
  nickname: "操作人",
  isOrdinaryUser: true,
  identitySwitchState: partnerSwitch
})
assert.strictEqual(partnerPatch.currentRoleLabel, "合作伙伴")
assert.strictEqual(partnerPatch.showOpcPassport, false)
assert.strictEqual(partnerPatch.partnerTopButtonAction, "switchToPersonal")

const forcedGuest = identityModel.resolveOrdinaryActiveSubject({
  storedActiveSubject: personalSubject,
  guestSubject,
  hasStoredFcId: false,
  hasStoredGuestId: true
})
assert.strictEqual(forcedGuest.activeSubject, guestSubject)
assert.strictEqual(forcedGuest.shouldPersistGuestSubject, true)
assert.deepStrictEqual(forcedGuest.subjectOptions, [guestSubject])

const retainedPartner = identityModel.resolveOrdinaryActiveSubject({
  storedActiveSubject: partnerSubject,
  guestSubject,
  hasStoredFcId: false,
  hasStoredGuestId: true
})
assert.strictEqual(retainedPartner.activeSubject, partnerSubject)
assert.strictEqual(retainedPartner.shouldPersistGuestSubject, false)
assert.deepStrictEqual(retainedPartner.subjectOptions, [partnerSubject, guestSubject])

assert.strictEqual(identityModel.resolveFcSubjectCandidate({
  storedActiveSubject: personalSubject,
  cloudSubject: partnerSubject,
  fcId: " fc-1 "
}), personalSubject)
assert.strictEqual(identityModel.resolveFcSubjectCandidate({
  storedActiveSubject: { subjectType: "personal", subjectId: "FC-OTHER" },
  cloudSubject: partnerSubject,
  fcId: "FC-1"
}), partnerSubject)
assert.strictEqual(identityModel.resolveFcSubjectCandidate({
  storedActiveSubject: guestSubject,
  cloudSubject: null,
  fcId: "FC-1"
}), guestSubject)

assert.strictEqual(identityModel.resolvePersonalSubjectFallback([
  partnerSubject,
  personalSubject
], guestSubject), personalSubject)
assert.strictEqual(identityModel.resolvePersonalSubjectFallback([partnerSubject], guestSubject), guestSubject)

assert.strictEqual(identityModel.resolveIdentitySwitchIntent({
  currentSubject: partnerSubject,
  buttonAction: "switchToPersonal"
}), "switchPersonal")
assert.strictEqual(identityModel.resolveIdentitySwitchIntent({
  currentSubject: personalSubject,
  buttonAction: "openPartnerApply"
}), "openPartnerApply")
assert.strictEqual(identityModel.resolveIdentitySwitchIntent({
  currentSubject: personalSubject,
  buttonAction: "switchToPartner"
}), "verifyPartner")
assert.strictEqual(identityModel.resolveIdentitySwitchIntent({
  currentSubject: personalSubject,
  buttonAction: "unsupported"
}), "ignore")
assert.strictEqual(identityModel.resolveIdentitySwitchIntent({
  currentSubject: personalSubject,
  buttonAction: ""
}), "openPartnerLogin")
assert.strictEqual(identityModel.resolveVerifiedPartnerSwitchIntent({
  entityAvailable: true,
  entityVerified: true
}), "switchPartner")
assert.strictEqual(identityModel.resolveVerifiedPartnerSwitchIntent({
  entityAvailable: true,
  entityVerified: false
}), "openPartnerLogin")
assert.strictEqual(identityModel.resolveVerifiedPartnerSwitchIntent({
  entityAvailable: false,
  entityVerified: true
}), "openPartnerLogin")

assert.strictEqual(identityModel.isEntitySubjectOwnedByIdentity(personalSubject, { fcId: "FC-1" }), false)
assert.strictEqual(identityModel.isEntitySubjectOwnedByIdentity({
  subjectType: "entity",
  guestId: "GUEST-1",
  accountKey: "ACCOUNT-1",
  operatorFcId: "FC-1"
}, {
  guestId: "GUEST-2",
  fcId: "FC-1",
  accountKey: "ACCOUNT-1"
}), false)
assert.strictEqual(identityModel.isEntitySubjectOwnedByIdentity({
  subjectType: "store",
  operatorGuestId: "guest-1"
}, { guestId: "GUEST-1" }), true)
assert.strictEqual(identityModel.isEntitySubjectOwnedByIdentity({
  subjectType: "entity",
  subjectAccountKey: "ACCOUNT-1"
}, { accountKey: "ACCOUNT-1" }), true)
assert.strictEqual(identityModel.isEntitySubjectOwnedByIdentity({
  subjectType: "entity",
  ownerFcId: "fc-1"
}, { fcId: "FC-1" }), true)
assert.strictEqual(identityModel.isEntitySubjectOwnedByIdentity({
  subjectType: "entity",
  ownerFcId: "FC-2"
}, { fcId: "FC-1" }), false)

console.log("profile-identity-model tests passed")
