import type { ColumnDef } from '../components/data-grid/data-grid-contract'

export interface Employee {
  id: number
  name: string
  department: string
  role: string
  status: 'Active' | 'On leave'
}

export const employeeColumns: ColumnDef<Employee>[] = [
  {
    header: 'ID',
    accessorKey: 'id',
    sortable: true,
  },
  {
    header: 'Name',
    accessorKey: 'name',
    sortable: true,
  },
  {
    header: 'Department',
    accessorKey: 'department',
    sortable: true,
  },
  {
    header: 'Role',
    accessorKey: 'role',
    sortable: true,
  },
  {
    header: 'Status',
    accessorKey: 'status',
    sortable: true,
  },
]

// Fictional records for homework demonstration.
export const employees: Employee[] = [
  {
    id: 1,
    name: 'An Nguyen',
    department: 'Engineering',
    role: 'Frontend Developer',
    status: 'Active',
  },
  {
    id: 2,
    name: 'Binh Tran',
    department: 'Design',
    role: 'Product Designer',
    status: 'Active',
  },
  {
    id: 3,
    name: 'Chi Le',
    department: 'Engineering',
    role: 'Backend Developer',
    status: 'On leave',
  },
  {
    id: 4,
    name: 'Dung Pham',
    department: 'Operations',
    role: 'Operations Specialist',
    status: 'Active',
  },
  {
    id: 5,
    name: 'Giang Ho',
    department: 'Human Resources',
    role: 'HR Specialist',
    status: 'Active',
  },
  {
    id: 6,
    name: 'Ha Vo',
    department: 'Engineering',
    role: 'QA Engineer',
    status: 'Active',
  },
  {
    id: 7,
    name: 'Khanh Dang',
    department: 'Design',
    role: 'UX Researcher',
    status: 'On leave',
  },
  {
    id: 8,
    name: 'Linh Bui',
    department: 'Finance',
    role: 'Accountant',
    status: 'Active',
  },
  {
    id: 9,
    name: 'Minh Do',
    department: 'Engineering',
    role: 'DevOps Engineer',
    status: 'Active',
  },
  {
    id: 10,
    name: 'Nam Huynh',
    department: 'Operations',
    role: 'Office Coordinator',
    status: 'On leave',
  },
  {
    id: 11,
    name: 'Phuong Vu',
    department: 'Finance',
    role: 'Financial Analyst',
    status: 'Active',
  },
  {
    id: 12,
    name: 'Trang Mai',
    department: 'Human Resources',
    role: 'Recruiter',
    status: 'Active',
  },
]