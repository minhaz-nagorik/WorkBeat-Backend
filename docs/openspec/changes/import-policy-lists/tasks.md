> **Read first — this task list is not the requirement.**
> Capability: `import-policy-lists`. Run `cd docs && openspec show import-policy-lists`.

## 1. API

- [x] 1.1 `portal/csv-import.ts`: parser, header drop, line checker, shared with the employee import
- [x] 1.2 Check and import routes for the three lists in `policy.controller.ts`, and WorkBeat private sites in `staff.controller.ts`
- [x] 1.3 `changes.ts`: one approval per import
- [x] 1.4 Unit test `csv-import.test.ts`; live check against `workbeat_dev`
- [x] 1.5 `portal-api.md`
- [ ] 1.6 Smoke tests for the three imports
