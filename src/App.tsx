import { DataGrid } from './components/data-grid/DataGrid'
import { employeeColumns, employees } from './data/employees'
import './App.css'

function App() {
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
        />
      </section>
    </main>
  )
}

export default App