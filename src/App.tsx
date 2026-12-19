import { useState } from 'react'
import { DataGrid } from './components/data-grid/DataGrid'
import { employeeColumns, employees } from './data/employees'
import type { Employee } from './data/employees'
import { AudioQueuePage } from './features/audio-queue/AudioQueuePage'
import { FlashSalePage } from './features/flash-sale/FlashSalePage'
import './App.css'

type Homework = 1 | 2 | 3

const homeworkDetails: Record<
  Homework,
  { title: string; description: string }
> = {
  1: {
    title: 'Enterprise Data Grid',
    description:
      'A React and TypeScript data grid built for accessible data exploration.',
  },
  2: {
    title: 'FIFO Audio Visualizer',
    description:
      'Audio preparation, cancellation, and playback with Web Audio API.',
  },
  3: {
    title: 'Flash Sale Engine',
    description:
      'Deadline-based countdown and versioned inventory reservations.',
  },
}

function App() {
  const [homework, setHomework] = useState<Homework>(1)
  const [lastSelectedEmployee, setLastSelectedEmployee] =
    useState<Employee | null>(null)

  return (
    <main className="app">
      <header className="page-header">
        <p className="eyebrow">LAB 02 · HOMEWORK {homework}</p>
        <h1>{homeworkDetails[homework].title}</h1>
        <p className="page-description">
          {homeworkDetails[homework].description}
        </p>
      </header>

      <nav className="homework-navigation" aria-label="Homework selection">
        {([1, 2, 3] as const).map((number) => (
          <button
            key={number}
            type="button"
            aria-pressed={homework === number}
            onClick={() => setHomework(number)}
          >
            Homework {number}
          </button>
        ))}
      </nav>

      {homework === 1 && (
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
      )}

      {homework === 2 && <AudioQueuePage />}

      {homework === 3 && <FlashSalePage />}
    </main>
  )
}

export default App