export default function PrivacyPage() {
  return (
    <main className="container app-main">
      <div className="page-heading"><h1>Privacy</h1></div>
      <div className="card card-body">
        <p>Expense Tracker stores account data, transaction records, categories, budgets, and Telegram link identifiers so the app and bot can provide the requested features.</p>
        <p>Telegram messages that contain transaction details or reporting questions are processed by a configured AI service to extract transaction parameters. Message contents are not written to usage logs.</p>
        <p>We record account usage counts by day and by minute for Gemini and database load monitoring. We do not use usage logs to store message text or Telegram chat contents.</p>
        <p>You can disconnect Telegram from your Profile page or use <code>/unlink</code>. Deleting your account removes its application data and Telegram link records.</p>
      </div>
    </main>
  );
}
