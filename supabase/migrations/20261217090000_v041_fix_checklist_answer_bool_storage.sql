-- v0.41: the technician checklist Yes/No buttons stored their answer wrapped as {"value":true/false}
-- instead of a plain boolean, because the client passed {value:v} into complete_checklist_item's
-- jsonb parameter. Every UI comparison against strict true/false (the Yes/No selected-highlight, and
-- the printed/emailed Work Report's tick/cross rendering) silently failed, since a truthy object is
-- never strictly equal to true or false. The client bug is fixed separately (the technician work
-- order screen now passes the boolean directly); this migration repairs any already-stored rows so
-- existing answers render correctly without requiring technicians to re-answer every checklist item.
update public.checklist_results
set result_value=result_value->'value'
where jsonb_typeof(result_value)='object' and result_value ? 'value' and jsonb_typeof(result_value->'value')='boolean';
