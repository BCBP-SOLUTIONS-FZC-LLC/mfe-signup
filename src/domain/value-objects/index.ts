// Value objects (LLD §6.1) are plain validated strings here: each rule in rules/signup-rules.ts is the
// one place that decides if a value is acceptable, and returns the normalised value.
export type Slug = string
export type WorkEmail = string
export type CompanyName = string
export type PersonName = string
export type TermsVersion = string
export type Seats = number
