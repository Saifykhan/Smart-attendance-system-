from pymongo import MongoClient
import json
from bson import json_util

def view_students():
    try:
        # Connect to MongoDB
        client = MongoClient("mongodb://localhost:27017/")
        db = client["saif"]
        collection = db["user"] # Student collection is called 'user'

        # Fetch all students
        students = list(collection.find())

        if not students:
            print("No students found in the database.")
            return

        # Format and print the data
        formatted_json = json.dumps(students, indent=2, default=json_util.default)
        print("--- Student Data in Database ---")
        print(formatted_json)
        print("--------------------------------")

    except Exception as e:
        print(f"Error connecting to database: {e}")

if __name__ == "__main__":
    view_students()
