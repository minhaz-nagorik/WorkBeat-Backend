## 1. Database

- [x] 1.1 0034: `employees.departments`, `dept_keys()`, data copied from `department`, triggers and the storage functions follow all departments
- [x] 1.2 Self-check `db/tests/0034_employee_departments_test.sql`; older self-checks write `departments`

## 2. API

- [x] 2.1 Employees CRUD and CSV import use `departments`
- [x] 2.2 Agent policy block rules: a department block only when all the person's departments have it
- [x] 2.3 Reports: category and the `department` filter follow every department
- [x] 2.4 Install picker keeps `department` as a joined string
