app/pages/enterprise/recovery-flow.tsx
import { useRouter } from 'next/router';
import Head from 'next/head';
import RecoveryWizard from '../../../components/enterprise/RecoveryWizard';

export default function RecoveryFlowPage() {
  const router = useRouter();
  const { employeeId } = router.query;

  const resolvedEmployeeId = Array.isArray(employeeId) ? employeeId[0] : employeeId ?? '';

  return (
    <>
      <Head>
        <title>Context Recovery — EnterpriseShield</title>
      </Head>
      <div className="min-h-screen bg-gray-50">
        <div className="max-w-4xl mx-auto py-10 px-4 sm:px-6 lg:px-8">
          <div className="mb-8">
            <button
              onClick={() => router.back()}
              className="inline-flex items-center text-sm font-medium text-gray-500 hover:text-gray-700 transition-colors"
            >
              <svg
                className="mr-2 h-4 w-4"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
              Back
            </button>
          </div>

          <div className="mb-8">
            <h1 className="text-2xl font-bold text-gray-900">Point-in-Time Context Recovery</h1>
            <p className="mt-1 text-sm text-gray-500">
              Select a snapshot and restore an employee's context to a previous state.
            </p>
          </div>

          {!resolvedEmployeeId ? (
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-12 text-center">
              <svg
                className="mx-auto h-12 w-12 text-gray-300"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={1.5}
                  d="M12 9v2m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                />
              </svg>
              <h3 className="mt-4 text-base font-semibold text-gray-700">No Employee Selected</h3>
              <p className="mt-2 text-sm text-gray-500">
                Please navigate to this page with a valid <code className="bg-gray-100 px-1 py-0.5 rounded text-xs font-mono">employeeId</code> query parameter.
              </p>
              <button
                onClick={() => router.push('/enterprise/employee-list')}
                className="mt-6 inline-flex items-center px-4 py-2 bg-indigo-600 text-white text-sm font-medium rounded-lg hover:bg-indigo-700 transition-colors"
              >
                Go to Employee List
              </button>
            </div>
          ) : (
            <RecoveryWizard employeeId={resolvedEmployeeId} />
          )}
        </div>
      </div>
    </>
  );
}