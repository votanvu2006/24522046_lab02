import { useState } from 'react'
import { DataGrid } from './components/data-grid/DataGrid'
import { employeeColumns, employees } from './data/employees'
import type { Employee } from './data/employees'
import './App.css'

function App() {
  const [lastSelectedEmployee, setLastSelectedEmployee] =
    useState<Employee | null>(null)

  return (
    <main className="app">
      <header className="page-header">
        <p className="eyebrow">LAB 02 · HOMEWORK 1</p>
        <h1>Enterprise Data Grid</h1>
        <p className="page-description">
          A React and TypeScript data grid built for accessible data exploration.
        </p>
      </header>

      <section className="overview" aria-labelledby="directory-title">
        <h2 id="directory-title">Employee directory</h2>
        <p>Explore fictional employee records across departments.</p>

        <DataGrid
          data={employees}
          columns={employeeColumns}
          ariaLabel="Employee records"
          getRowId={(employee) => employee.id}
          onRowSelect={setLastSelectedEmployee}
        />

        <section aria-labelledby="selection-title">
          <h3 id="selection-title">Last selected employee</h3>

          {lastSelectedEmployee ? (
            <dl>
              <dt>Name</dt>
              <dd>{lastSelectedEmployee.name}</dd>

              <dt>Department</dt>
              <dd>{lastSelectedEmployee.department}</dd>

              <dt>Role</dt>
              <dd>{lastSelectedEmployee.role}</dd>

              <dt>Status</dt>
              <dd>{lastSelectedEmployee.status}</dd>
            </dl>
          ) : (
            <p>Select an employee to display their details.</p>
          )}
        </section>
      </section>
    </main>
  )
}

export default App