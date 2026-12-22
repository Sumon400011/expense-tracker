import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });
import { connectDb } from "@/lib/db";
import { User } from "@/models/User";
import { Category } from "@/models/Category";
import { Transaction } from "@/models/Transaction";
import { Budget } from "@/models/Budget";
import { PasswordReset } from "@/models/PasswordReset";

async function migrate() {
  await connectDb();
  await Promise.all([
    User.syncIndexes(),
    Category.syncIndexes(),
    Transaction.syncIndexes(),
    Budget.syncIndexes(),
    PasswordReset.syncIndexes(),
  ]);
  console.log("Migration complete.");
  process.exit(0);
}

migrate().catch((error) => {
  console.error(error);
  process.exit(1);
});
