/** Role-aware copy — parents see “kids”; therapists/clinics see “clients”. */

export type AdminRole = 'therapist' | 'parent' | string | null | undefined

export function isParentRole(role: AdminRole): boolean {
  return role === 'parent'
}

/** Singular learner noun: "kid" | "client" */
export function learnerSingular(role: AdminRole, capitalize = false): string {
  const word = isParentRole(role) ? 'kid' : 'client'
  return capitalize ? word.charAt(0).toUpperCase() + word.slice(1) : word
}

/** Plural learner noun: "Kids" | "Clients" (default capitalized for nav/titles) */
export function learnerPlural(role: AdminRole, capitalize = true): string {
  const word = isParentRole(role) ? 'kids' : 'clients'
  return capitalize ? word.charAt(0).toUpperCase() + word.slice(1) : word
}

export function roleBadgeLabel(role: AdminRole): string {
  return role === 'therapist' ? 'Therapist / BCBA' : 'Parent / Guardian'
}

/** Short blurb under the Learners page title. */
export function learnersPageHint(role: AdminRole): string {
  return isParentRole(role)
    ? 'Your kids at home. Tap one to edit presets and game settings.'
    : 'Clients and patients you manage. Tap one to edit presets and settings.'
}

export function orgShareHint(role: AdminRole): string {
  return isParentRole(role)
    ? 'Share this code with your clinic or school so they can see your kids’ session data.'
    : 'Share this code with parents or colleagues so they can join and you can see shared client data.'
}
