import { useState } from 'react'
import { DataGrid } from './components/data-grid/DataGrid'
import { employeeColumns, employees } from './data/employees'
import type { Employee } from './data/employees'
import { AudioQueuePage } from './features/audio-queue/AudioQueuePage'
import './App.css'

function App() {
  const [homework, setHomework] = useState<1 | 2>(1)
  const [lastSelectedEmployee, setLastSelectedEmployee] =
    useState<Employee | null>(null)

  return (
    <main className="app">
      <header className="page-header">
        <p className="eyebrow">LAB 02 · HOMEWORK {homework}</p>

        <h1>
          {homework === 1
            ? 'Enterprise Data Grid'
            : 'FIFO Audio Visualizer'}
        </h1>

        <p className="page-description">
          {homework === 1
            ? 'A React and TypeScript data grid built for accessible data exploration.'
            : 'Audio preparation, cancellation, and playback with Web Audio API.'}
        </p>
      </header>

      <nav className="homework-navigation" aria-label="Homework selection">
        <button
          type="button"
          aria-pressed={homework === 1}
          onClick={() => setHomework(1)}
        >
          Homework 1
        </button>

        <button
          type="button"
          aria-pressed={homework === 2}
          onClick={() => setHomework(2)}
        >
          Homework 2
        </button>
      </nav>

      {homework === 1 ? (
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
      ) : (
        <AudioQueuePage />
      )}
    </main>
  )
}

export default App