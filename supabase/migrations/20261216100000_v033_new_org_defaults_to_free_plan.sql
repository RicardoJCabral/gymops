-- v0.33: new organizations (self-registered via onboarding, or owner-created) now default to
-- the 'free' plan tier instead of 'gold'. Every brand-new client starts on a free trial; the
-- platform owner reviews and upgrades the plan manually (set_organization_plan_tier, v0.31)
-- once a real contract/subscription is agreed with the client. Existing organizations keep
-- whatever plan_tier they already have - this only changes the default for NEW rows.
alter table public.organizations alter column plan_tier set default 'free';
