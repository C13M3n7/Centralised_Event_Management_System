"""
Google Forms Auto-Generator - QUICK VERSION (15 minutes)
=========================================================

A streamlined version of the user testing feedback form that focuses on
core functionality and can be completed in approximately 15 minutes.

Prerequisites:
1. Enable Google Forms API in Google Cloud Console
2. Create OAuth 2.0 credentials
3. Install required packages: pip install google-auth google-auth-oauthlib google-auth-httplib2 google-api-python-client

Usage:
    python create_google_form_quick.py
"""

import os.path
from google.auth.transport.requests import Request
from google.oauth2.credentials import Credentials
from google_auth_oauthlib.flow import InstalledAppFlow
from googleapiclient.discovery import build
from googleapiclient.errors import HttpError

SCOPES = ['https://www.googleapis.com/auth/forms.body']

def get_credentials():
    """Gets valid user credentials from storage or initiates OAuth flow."""
    creds = None
    if os.path.exists('token.json'):
        creds = Credentials.from_authorized_user_file('token.json', SCOPES)
    
    if not creds or not creds.valid:
        if creds and creds.expired and creds.refresh_token:
            creds.refresh(Request())
        else:
            flow = InstalledAppFlow.from_client_secrets_file(
                'credentials.json', SCOPES)
            creds = flow.run_local_server(port=0)
        
        with open('token.json', 'w') as token:
            token.write(creds.to_json())
    
    return creds


def create_question_item(question_data, index):
    """Helper function to create a question item from question data."""
    item = {
        "item": {
            "title": question_data["title"],
            "questionItem": {
                "question": {
                    "required": question_data.get("required", False)
                }
            }
        },
        "location": {"index": index}
    }
    
    if "description" in question_data:
        item["item"]["description"] = question_data["description"]
    
    if question_data["type"] == "RADIO":
        item["item"]["questionItem"]["question"]["choiceQuestion"] = {
            "type": "RADIO",
            "options": [{"value": opt} for opt in question_data["options"]],
            "shuffle": False
        }
    elif question_data["type"] == "CHECKBOX":
        item["item"]["questionItem"]["question"]["choiceQuestion"] = {
            "type": "CHECKBOX",
            "options": [{"value": opt} for opt in question_data["options"]],
            "shuffle": False
        }
    elif question_data["type"] == "SCALE":
        scale_data = question_data["scale"]
        item["item"]["questionItem"]["question"]["scaleQuestion"] = {
            "low": scale_data["low"],
            "high": scale_data["high"]
        }
        if "lowLabel" in scale_data:
            item["item"]["questionItem"]["question"]["scaleQuestion"]["lowLabel"] = scale_data["lowLabel"]
        if "highLabel" in scale_data:
            item["item"]["questionItem"]["question"]["scaleQuestion"]["highLabel"] = scale_data["highLabel"]
    elif question_data["type"] == "PARAGRAPH":
        item["item"]["questionItem"]["question"]["textQuestion"] = {
            "paragraph": True
        }
    elif question_data["type"] == "TEXT":
        item["item"]["questionItem"]["question"]["textQuestion"] = {
            "paragraph": False
        }
    
    return item


def create_quick_form():
    """Creates a streamlined 15-minute user testing feedback form."""
    
    try:
        creds = get_credentials()
        service = build('forms', 'v1', credentials=creds)
        
        # Create form
        NEW_FORM = {
            "info": {
                "title": "User Testing Feedback - Quick Survey (15 min)",
                "documentTitle": "Quick User Testing Form"
            }
        }
        
        result = service.forms().create(body=NEW_FORM).execute()
        form_id = result['formId']
        
        print(f"✅ Form created successfully!")
        print(f"📋 Form ID: {form_id}")
        
        # Build all requests
        requests = []
        index = 0
        
        # ==========================================
        # INTRO & CONSENT
        # ==========================================
        requests.append({
            "updateFormInfo": {
                "info": {
                    "description": (
                        "Thank you for testing our Event Management System!\n\n"
                        "⏱️ Time Required: ~15 minutes\n\n"
                        "What you'll test:\n"
                        "✅ Browsing events\n"
                        "✅ User registration & login\n"
                        "✅ Ticket booking\n"
                        "✅ F&B ordering\n"
                        "✅ Vendor application\n"
                        "✅ Overall usability\n\n"
                        "Testing URL: [INSERT YOUR URL HERE]\n\n"
                        "Please be honest - we want to improve!"
                    )
                },
                "updateMask": "description"
            }
        })
        
        requests.append({
            "createItem": {
                "item": {
                    "title": "I consent to participate in this user testing",
                    "questionItem": {
                        "question": {
                            "required": True,
                            "choiceQuestion": {
                                "type": "RADIO",
                                "options": [
                                    {"value": "Yes, I agree"},
                                    {"value": "No"}
                                ]
                            }
                        }
                    }
                },
                "location": {"index": index}
            }
        })
        index += 1
        
        # ==========================================
        # QUICK PROFILE
        # ==========================================
        requests.append({
            "createItem": {
                "item": {
                    "title": "Your Experience",
                    "description": "Quick profile questions",
                    "pageBreakItem": {}
                },
                "location": {"index": index}
            }
        })
        index += 1
        
        profile_questions = [
            {
                "title": "Technical proficiency level",
                "type": "RADIO",
                "required": True,
                "options": ["Beginner", "Intermediate", "Advanced"]
            },
            {
                "title": "Device used for testing",
                "type": "RADIO",
                "required": True,
                "options": ["Desktop/Laptop", "Mobile Phone", "Tablet"]
            }
        ]
        
        for q in profile_questions:
            requests.append({"createItem": create_question_item(q, index)})
            index += 1
        
        # ==========================================
        # BROWSING & DISCOVERY
        # ==========================================
        requests.append({
            "createItem": {
                "item": {
                    "title": "Task 1: Browse Events (2 min)",
                    "description": (
                        "🎯 TASK: Explore the homepage and browse available events\n\n"
                        "1. Visit the homepage\n"
                        "2. Browse events\n"
                        "3. Click on an event to view details"
                    ),
                    "pageBreakItem": {}
                },
                "location": {"index": index}
            }
        })
        index += 1
        
        browsing_questions = [
            {
                "title": "How easy was it to browse events?",
                "type": "SCALE",
                "required": True,
                "description": "1 = Very difficult, 5 = Very easy",
                "scale": {"low": 1, "high": 5}
            },
            {
                "title": "Was event information clear and complete?",
                "type": "RADIO",
                "required": True,
                "options": ["Yes, very clear", "Mostly clear", "Somewhat unclear", "Very unclear"]
            },
            {
                "title": "Any issues with browsing?",
                "type": "PARAGRAPH",
                "required": False
            }
        ]
        
        for q in browsing_questions:
            requests.append({"createItem": create_question_item(q, index)})
            index += 1
        
        # ==========================================
        # AUTHENTICATION
        # ==========================================
        requests.append({
            "createItem": {
                "item": {
                    "title": "Task 2: Sign In / Register (3 min)",
                    "description": (
                        "🎯 TASK: Create an account or sign in\n\n"
                        "1. Find the login/register option\n"
                        "2. Sign in (Google recommended for testing)\n"
                        "3. Access your profile/dashboard"
                    ),
                    "pageBreakItem": {}
                },
                "location": {"index": index}
            }
        })
        index += 1
        
        auth_questions = [
            {
                "title": "Rate the sign-in/registration process",
                "type": "SCALE",
                "required": True,
                "description": "1 = Very difficult, 5 = Very easy",
                "scale": {"low": 1, "high": 5}
            },
            {
                "title": "Did you encounter any errors during authentication?",
                "type": "RADIO",
                "required": True,
                "options": ["No, worked smoothly", "Minor issues", "Major problems"]
            },
            {
                "title": "Could you easily access your profile/dashboard?",
                "type": "RADIO",
                "required": True,
                "options": ["Yes", "No", "Unclear where to find it"]
            }
        ]
        
        for q in auth_questions:
            requests.append({"createItem": create_question_item(q, index)})
            index += 1
        
        # ==========================================
        # TICKET BOOKING
        # ==========================================
        requests.append({
            "createItem": {
                "item": {
                    "title": "Task 3: Book Tickets (4 min)",
                    "description": (
                        "🎯 TASK: Select and book event tickets\n\n"
                        "1. Choose a paid event\n"
                        "2. Select ticket type and quantity\n"
                        "3. Go through booking process (stop before payment)"
                    ),
                    "pageBreakItem": {}
                },
                "location": {"index": index}
            }
        })
        index += 1
        
        booking_questions = [
            {
                "title": "Rate the ticket booking experience",
                "type": "SCALE",
                "required": True,
                "description": "1 = Very confusing, 5 = Very smooth",
                "scale": {"low": 1, "high": 5}
            },
            {
                "title": "Were ticket prices and totals clear?",
                "type": "RADIO",
                "required": True,
                "options": ["Yes, very clear", "Somewhat clear", "Not clear"]
            },
            {
                "title": "Would you feel comfortable completing a real purchase?",
                "type": "RADIO",
                "required": True,
                "options": ["Yes", "Maybe", "No"]
            },
            {
                "title": "Main issue with ticket booking (if any)",
                "type": "PARAGRAPH",
                "required": False
            }
        ]
        
        for q in booking_questions:
            requests.append({"createItem": create_question_item(q, index)})
            index += 1
        
        # ==========================================
        # F&B ORDERING
        # ==========================================
        requests.append({
            "createItem": {
                "item": {
                    "title": "Task 4: Order F&B (3 min)",
                    "description": (
                        "🎯 TASK: Browse and order food/beverages\n\n"
                        "1. Find an event with F&B options\n"
                        "2. Browse the menu\n"
                        "3. Add items to cart"
                    ),
                    "pageBreakItem": {}
                },
                "location": {"index": index}
            }
        })
        index += 1
        
        fnb_questions = [
            {
                "title": "How easy was it to find and order F&B?",
                "type": "SCALE",
                "required": True,
                "description": "1 = Very difficult, 5 = Very easy",
                "scale": {"low": 1, "high": 5}
            },
            {
                "title": "Was the menu presentation clear?",
                "type": "RADIO",
                "required": True,
                "options": ["Yes, very clear", "Mostly clear", "Somewhat unclear", "Very unclear"]
            },
            {
                "title": "Could you easily add items to cart?",
                "type": "RADIO",
                "required": True,
                "options": ["Yes", "With some difficulty", "No"]
            }
        ]
        
        for q in fnb_questions:
            requests.append({"createItem": create_question_item(q, index)})
            index += 1
        
        # ==========================================
        # VENDOR APPLICATION
        # ==========================================
        requests.append({
            "createItem": {
                "item": {
                    "title": "Task 5: Vendor Application (2 min)",
                    "description": (
                        "🎯 TASK: Apply to become a vendor\n\n"
                        "1. Find the vendor application page\n"
                        "2. Start filling out the application\n"
                        "3. Explore the process (can skip upload documents)"
                    ),
                    "pageBreakItem": {}
                },
                "location": {"index": index}
            }
        })
        index += 1
        
        vendor_questions = [
            {
                "title": "Rate the vendor application process",
                "type": "SCALE",
                "required": True,
                "description": "1 = Very confusing, 5 = Very clear",
                "scale": {"low": 1, "high": 5}
            },
            {
                "title": "Were required fields clearly marked?",
                "type": "RADIO",
                "required": True,
                "options": ["Yes", "Mostly", "No"]
            },
            {
                "title": "If you accessed the vendor dashboard, was it intuitive?",
                "type": "RADIO",
                "required": False,
                "options": ["Yes", "Somewhat", "No", "Didn't access it"]
            }
        ]
        
        for q in vendor_questions:
            requests.append({"createItem": create_question_item(q, index)})
            index += 1
        
        # ==========================================
        # OVERALL UI/UX
        # ==========================================
        requests.append({
            "createItem": {
                "item": {
                    "title": "Overall Experience",
                    "description": "Your overall impressions",
                    "pageBreakItem": {}
                },
                "location": {"index": index}
            }
        })
        index += 1
        
        overall_questions = [
            {
                "title": "Rate the overall visual design",
                "type": "SCALE",
                "required": True,
                "description": "1 = Very poor, 5 = Excellent",
                "scale": {"low": 1, "high": 5}
            },
            {
                "title": "Rate the platform's performance/speed",
                "type": "SCALE",
                "required": True,
                "description": "1 = Very slow, 5 = Very fast",
                "scale": {"low": 1, "high": 5}
            },
            {
                "title": "Was navigation intuitive?",
                "type": "RADIO",
                "required": True,
                "options": ["Yes, always clear", "Mostly clear", "Often confused", "Very confusing"]
            },
            {
                "title": "Did you encounter any bugs or errors?",
                "type": "RADIO",
                "required": True,
                "options": ["No issues", "Minor issues", "Major issues"]
            },
            {
                "title": "If yes, briefly describe the bugs/errors",
                "type": "PARAGRAPH",
                "required": False
            }
        ]
        
        for q in overall_questions:
            requests.append({"createItem": create_question_item(q, index)})
            index += 1
        
        # ==========================================
        # FINAL THOUGHTS
        # ==========================================
        requests.append({
            "createItem": {
                "item": {
                    "title": "Final Feedback",
                    "description": "Last few questions!",
                    "pageBreakItem": {}
                },
                "location": {"index": index}
            }
        })
        index += 1
        
        final_questions = [
            {
                "title": "Overall satisfaction (1-10)",
                "type": "SCALE",
                "required": True,
                "description": "1 = Terrible, 10 = Excellent",
                "scale": {"low": 1, "high": 10}
            },
            {
                "title": "Would you recommend this platform?",
                "type": "SCALE",
                "required": True,
                "description": "1 = Not at all, 10 = Definitely",
                "scale": {"low": 1, "high": 10}
            },
            {
                "title": "What did you LIKE most?",
                "type": "PARAGRAPH",
                "required": True
            },
            {
                "title": "What needs the MOST improvement?",
                "type": "PARAGRAPH",
                "required": True
            },
            {
                "title": "Any other feedback?",
                "type": "PARAGRAPH",
                "required": False
            }
        ]
        
        for q in final_questions:
            requests.append({"createItem": create_question_item(q, index)})
            index += 1
        
        # Execute batch update
        print("\n📝 Adding all questions to form...")
        batch_update = {"requests": requests}
        service.forms().batchUpdate(formId=form_id, body=batch_update).execute()
        
        print("\n" + "="*60)
        print("🎉 SUCCESS! Quick form created!")
        print("="*60)
        print(f"\n📋 Form ID: {form_id}")
        print(f"\n🔗 URLs:")
        print(f"   Edit: https://docs.google.com/forms/d/{form_id}/edit")
        print(f"   View: https://docs.google.com/forms/d/{form_id}/viewform")
        print("\n⏱️  Estimated completion time: ~15 minutes")
        print("\n💡 Next Steps:")
        print("   1. Open the edit URL")
        print("   2. Update the testing URL in the intro")
        print("   3. Test it yourself")
        print("   4. Share with testers")
        print("\n✨ Happy Testing!")
        
        return form_id
        
    except HttpError as error:
        print(f'❌ An error occurred: {error}')
        return None


if __name__ == '__main__':
    print("="*60)
    print("Google Forms Auto-Generator - QUICK VERSION")
    print("15-Minute User Testing Survey")
    print("="*60)
    print("\n🚀 Creating streamlined form...\n")
    
    create_quick_form()
