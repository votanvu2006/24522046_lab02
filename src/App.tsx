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

      <section className="overview" aria-labelledby="overview-title">
        <h2 id="overview-title">Project overview</h2>
        <p>
          This homework focuses on sorting, filtering, pagination, and keyboard
          navigation using semantic HTML and accessible interactions.
        </p>
        <p>
          Accessibility target: WCAG 2.2 Level AA, supported by automated checks
          and manual testing.
        </p>
      </section>
    </main>
  )
}

export default App