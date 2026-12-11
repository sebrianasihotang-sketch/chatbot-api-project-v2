alter table public.ruangapi_progress
  drop constraint if exists ruangapi_progress_module_id_check;

alter table public.ruangapi_progress
  add constraint ruangapi_progress_module_id_check
  check (module_id in ('M1', 'M2', 'M3', 'M4', 'M5', 'M6', 'M7', 'P09', 'P10', 'P11', 'P12', 'P13', 'P14', 'P15'));
