"""
Google Forms Auto-Generator - FLEXIBLE VERSION
===============================================

Creates a flexible user testing form where testers can choose which sections
they want to test (User Dashboard, Vendor Dashboard, or both).

Features:
- Role-based section selection
- Dynamic conditional questions
- 15-20 minutes per role
- Better UX with predefined options

Prerequisites:
1. Enable Google Forms API in Google Cloud Console
2. Create OAuth 2.0 credentials
3. Install: pip install google-auth google-auth-oauthlib google-auth-httplib2 google-api-python-client

Usage:
    python create_google_form_flexible.py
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


def create_flexible_form():
    """Creates a flexible testing form with role-based sections."""
    
    try:
        creds = get_credentials()
        service = build('forms', 'v1', credentials=creds)
        
        # Create form
        NEW_FORM = {
            "info": {
                "title": "City Services Event - User Testing Feedback",
                "documentTitle": "Flexible User Testing Form"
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
                        "Thank you for testing City Services Event platform!\n\n"
                        "⏱️ Time: 15-20 minutes per role tested\n"
                        "🌐 Testing URL: www.cityservicesevent.com\n\n"
                        "📋 What You'll Test:\n"
                        "You can choose to test one or both roles:\n"
                        "✅ User Dashboard (browse events, book tickets, order F&B)\n"
                        "✅ Vendor Dashboard (apply as vendor, manage business)\n\n"
                        "🔐 Login Methods Available:\n"
                        "• Google Sign-In\n"
                        "• OTP Verification (Email/Phone)\n\n"
                        "Please be honest with your feedback - we want to improve!"
                    )
                },
                "updateMask": "description"
            }
        })
        
        # Consent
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
                                    {"value": "Yes, I agree to participate"},
                                    {"value": "No, I do not wish to participate"}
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
        # TESTER PROFILE
        # ==========================================
        requests.append({
            "createItem": {
                "item": {
                    "title": "About You",
                    "description": "Quick profile information",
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
                "options": ["Beginner", "Intermediate", "Advanced", "Expert"]
            },
            {
                "title": "Device used for testing",
                "type": "RADIO",
                "required": True,
                "options": ["Desktop/Laptop (Windows)", "Desktop/Laptop (Mac)", "Mobile Phone (iOS)", "Mobile Phone (Android)", "Tablet"]
            },
            {
                "title": "Browser used",
                "type": "RADIO",
                "required": True,
                "options": ["Google Chrome", "Mozilla Firefox", "Safari", "Microsoft Edge", "Other"]
            }
        ]
        
        for q in profile_questions:
            requests.append({"createItem": create_question_item(q, index)})
            index += 1
        
        # ==========================================
        # ROLE SELECTION
        # ==========================================
        requests.append({
            "createItem": {
                "item": {
                    "title": "Testing Path Selection",
                    "description": "Choose which role(s) you want to test",
                    "pageBreakItem": {}
                },
                "location": {"index": index}
            }
        })
        index += 1
        
        requests.append({
            "createItem": {
                "item": {
                    "title": "Which role(s) do you want to test?",
                    "description": "Select all that apply - you can test both!",
                    "questionItem": {
                        "question": {
                            "required": True,
                            "choiceQuestion": {
                                "type": "CHECKBOX",
                                "options": [
                                    {"value": "User Dashboard (Browse events, book tickets, order F&B)"},
                                    {"value": "Vendor Dashboard (Apply as vendor, manage business)"}
                                ]
                            }
                        }
                    }
                },
                "location": {"index": index}
            }
        })
        index += 1
        
        # Execute first batch
        print("\n📝 Adding questions to form (Part 1/3)...")
        batch_update_1 = {"requests": requests}
        service.forms().batchUpdate(formId=form_id, body=batch_update_1).execute()
        print("✅ Part 1 complete!")
        
        # Add USER DASHBOARD section (index is where we left off)
        user_section_end = add_user_dashboard_section(service, form_id, index)
        
        # Add VENDOR DASHBOARD section (continue from where user section ended)
        vendor_section_end = add_vendor_dashboard_section(service, form_id, user_section_end)
        
        # Add OVERALL section (continue from where vendor section ended)
        add_overall_section(service, form_id, vendor_section_end)
        
        print("\n" + "="*60)
        print("🎉 SUCCESS! Flexible form created!")
        print("="*60)
        print(f"\n📋 Form ID: {form_id}")
        print(f"\n🔗 URLs:")
        print(f"   Edit: https://docs.google.com/forms/d/{form_id}/edit")
        print(f"   View: https://docs.google.com/forms/d/{form_id}/viewform")
        print("\n💡 Features:")
        print("   ✓ Testers choose which role(s) to test")
        print("   ✓ 15-20 minutes per role")
        print("   ✓ Dynamic sections based on selection")
        print("   ✓ Better question formats with options")
        print("\n📝 Note: Google Forms API doesn't support full conditional")
        print("   logic via API. After creation, manually set up section")
        print("   navigation in the Forms editor if needed.")
        print("\n✨ Happy Testing!")
        
        return form_id
        
    except HttpError as error:
        print(f'❌ An error occurred: {error}')
        return None


def add_user_dashboard_section(service, form_id, start_index):
    """Adds the User Dashboard testing section."""
    print("\n📝 Adding questions to form (Part 2/3)...")
    
    requests = []
    index = start_index
    
    # Section header
    requests.append({
        "createItem": {
            "item": {
                "title": "🎯 USER DASHBOARD TESTING",
                "description": (
                    "⚠️ ONLY complete this section if you selected 'User Dashboard' testing.\n"
                    "If you didn't select this, click NEXT to skip to the next section.\n\n"
                    "📍 Testing URL: www.cityservicesevent.com\n\n"
                    "You will test:\n"
                    "• Browsing events\n"
                    "• Sign in/Register\n"
                    "• Booking tickets\n"
                    "• Ordering F&B"
                ),
                "pageBreakItem": {}
            },
            "location": {"index": index}
        }
    })
    index += 1
    
    # === BROWSING & DISCOVERY ===
    requests.append({
        "createItem": {
            "item": {
                "title": "Part A: Browse & Discover Events",
                "description": "Task: Explore the homepage and browse available events",
                "textItem": {}
            },
            "location": {"index": index}
        }
    })
    index += 1
    
    browsing_questions = [
        {
            "title": "How easy was it to browse events?",
            "type": "SCALE",
            "required": False,
            "description": "1 = Very difficult, 5 = Very easy",
            "scale": {"low": 1, "high": 5}
        },
        {
            "title": "Did you find the event information complete enough?",
            "type": "RADIO",
            "required": False,
            "options": [
                "Yes, all information was clear",
                "Mostly complete, minor details missing",
                "No, important information was missing"
            ]
        },
        {
            "title": "If information was missing, what was missing?",
            "type": "PARAGRAPH",
            "required": False,
            "description": "Please specify what information you needed but couldn't find"
        },
        {
            "title": "What worked well in browsing? (Select all that apply)",
            "type": "CHECKBOX",
            "required": False,
            "options": [
                "Appealing UI design",
                "Fast loading of information",
                "Clear event categories",
                "Easy navigation",
                "Good image quality",
                "Well-organized layout",
                "Other (please specify below)"
            ]
        },
        {
            "title": "If you selected 'Other' above, please specify:",
            "type": "TEXT",
            "required": False
        },
        {
            "title": "What was frustrating or confusing?",
            "type": "PARAGRAPH",
            "required": False
        }
    ]
    
    for q in browsing_questions:
        requests.append({"createItem": create_question_item(q, index)})
        index += 1
    
    # === AUTHENTICATION ===
    requests.append({
        "createItem": {
            "item": {
                "title": "Part B: Sign In / Register",
                "description": "Task: Create account or sign in using Google or OTP verification",
                "textItem": {}
            },
            "location": {"index": index}
        }
    })
    index += 1
    
    auth_questions = [
        {
            "title": "Which sign-in method did you use?",
            "type": "RADIO",
            "required": False,
            "options": [
                "Google Sign-In",
                "OTP Verification (Email/Phone)",
                "Other"
            ]
        },
        {
            "title": "If you selected 'Other', please specify:",
            "type": "TEXT",
            "required": False
        },
        {
            "title": "Rate the ease of the authentication process",
            "type": "SCALE",
            "required": False,
            "description": "1 = Very difficult, 5 = Very easy",
            "scale": {"low": 1, "high": 5}
        },
        {
            "title": "Did you encounter any errors during sign-in?",
            "type": "RADIO",
            "required": False,
            "options": ["No, worked smoothly", "Yes, minor issues", "Yes, major problems"]
        },
        {
            "title": "If yes, describe the errors:",
            "type": "PARAGRAPH",
            "required": False
        },
        {
            "title": "Could you easily access your profile/dashboard after login?",
            "type": "RADIO",
            "required": False,
            "options": ["Yes, automatic redirect", "Yes, but had to find it manually", "No, couldn't find it"]
        }
    ]
    
    for q in auth_questions:
        requests.append({"createItem": create_question_item(q, index)})
        index += 1
    
    # === TICKET BOOKING ===
    requests.append({
        "createItem": {
            "item": {
                "title": "Part C: Book Event Tickets",
                "description": "Task: Select an event and go through the ticket booking process",
                "textItem": {}
            },
            "location": {"index": index}
        }
    })
    index += 1
    
    booking_questions = [
        {
            "title": "Rate the ticket booking experience",
            "type": "SCALE",
            "required": False,
            "description": "1 = Very confusing, 5 = Very smooth",
            "scale": {"low": 1, "high": 5}
        },
        {
            "title": "Were ticket prices and totals calculated correctly?",
            "type": "RADIO",
            "required": False,
            "options": ["Yes, accurate", "No, there were errors", "Didn't check"]
        },
        {
            "title": "Did you receive clear feedback about your actions?",
            "type": "RADIO",
            "required": False,
            "description": "e.g., ticket added confirmation, loading states",
            "options": [
                "Yes, always knew what was happening",
                "Sometimes, but some actions were unclear",
                "No, often unsure if actions worked"
            ]
        },
        {
            "title": "What actions were unclear? (If you said feedback was unclear)",
            "type": "PARAGRAPH",
            "required": False,
            "description": "Please specify which actions didn't provide clear feedback"
        },
        {
            "title": "Would you feel comfortable completing a real purchase?",
            "type": "RADIO",
            "required": False,
            "options": ["Yes, definitely", "Maybe", "No"]
        },
        {
            "title": "Why or why not?",
            "type": "PARAGRAPH",
            "required": False
        }
    ]
    
    for q in booking_questions:
        requests.append({"createItem": create_question_item(q, index)})
        index += 1
    
    # === F&B ORDERING ===
    requests.append({
        "createItem": {
            "item": {
                "title": "Part D: Food & Beverage Ordering",
                "description": "Task: Browse F&B options and add items to cart",
                "textItem": {}
            },
            "location": {"index": index}
        }
    })
    index += 1
    
    fnb_questions = [
        {
            "title": "Were F&B options easy to find?",
            "type": "RADIO",
            "required": False,
            "options": ["Yes, very obvious", "Yes, but took some looking", "No, hard to find", "Couldn't find any"]
        },
        {
            "title": "Rate the menu presentation",
            "type": "SCALE",
            "required": False,
            "description": "1 = Very unclear, 5 = Very clear",
            "scale": {"low": 1, "high": 5}
        },
        {
            "title": "Could you easily add items to cart?",
            "type": "RADIO",
            "required": False,
            "options": ["Yes, simple process", "Yes, with some difficulty", "No, very confusing"]
        },
        {
            "title": "What F&B features worked well? (Select all that apply)",
            "type": "CHECKBOX",
            "required": False,
            "options": [
                "Clear item descriptions",
                "Good food images",
                "Easy customization options",
                "Simple cart management",
                "Clear pricing",
                "Dietary information visible",
                "Other (please specify below)"
            ]
        },
        {
            "title": "If you selected 'Other' above, please specify:",
            "type": "TEXT",
            "required": False
        },
        {
            "title": "What needs improvement in F&B ordering?",
            "type": "PARAGRAPH",
            "required": False
        }
    ]
    
    for q in fnb_questions:
        requests.append({"createItem": create_question_item(q, index)})
        index += 1
    
    # Execute batch update
    batch_update = {"requests": requests}
    service.forms().batchUpdate(formId=form_id, body=batch_update).execute()
    print("✅ Part 2 complete!")
    
    # Return the last index used
    return index


def add_vendor_dashboard_section(service, form_id, start_index):
    """Adds the Vendor Dashboard testing section."""
    print("\n📝 Adding questions to form (Part 3/3)...")
    
    requests = []
    index = start_index
    
    # Section header
    requests.append({
        "createItem": {
            "item": {
                "title": "🎯 VENDOR DASHBOARD TESTING",
                "description": (
                    "⚠️ ONLY complete this section if you selected 'Vendor Dashboard' testing.\n"
                    "If you didn't select this, click NEXT to skip to Overall Experience.\n\n"
                    "📍 Testing URL: www.cityservicesevent.com\n\n"
                    "You will test:\n"
                    "• Finding and completing vendor application\n"
                    "• Accessing vendor dashboard\n"
                    "• Managing vendor features"
                ),
                "pageBreakItem": {}
            },
            "location": {"index": index}
        }
    })
    index += 1
    
    # === VENDOR APPLICATION ===
    requests.append({
        "createItem": {
            "item": {
                "title": "Part A: Vendor Application Process",
                "description": "Task: Find and complete the vendor application form",
                "textItem": {}
            },
            "location": {"index": index}
        }
    })
    index += 1
    
    vendor_app_questions = [
        {
            "title": "How easy was it to find the vendor application?",
            "type": "SCALE",
            "required": False,
            "description": "1 = Very difficult, 5 = Very easy",
            "scale": {"low": 1, "high": 5}
        },
        {
            "title": "Rate the clarity of the application form",
            "type": "SCALE",
            "required": False,
            "description": "1 = Very confusing, 5 = Very clear",
            "scale": {"low": 1, "high": 5}
        },
        {
            "title": "What information was required? (Select all that apply)",
            "type": "CHECKBOX",
            "required": False,
            "options": [
                "Business name",
                "Business type/category",
                "Contact information",
                "Business registration documents",
                "ID verification",
                "Business description",
                "Menu/service details",
                "Bank/payment information",
                "Other (please specify below)"
            ]
        },
        {
            "title": "If you selected 'Other' above, please specify:",
            "type": "TEXT",
            "required": False
        },
        {
            "title": "Were required fields clearly marked?",
            "type": "RADIO",
            "required": False,
            "options": ["Yes, very clear", "Mostly clear", "Not clear"]
        },
        {
            "title": "How was the document upload process?",
            "type": "RADIO",
            "required": False,
            "options": [
                "Easy, no issues",
                "Worked but slow",
                "Difficult, had errors",
                "Very difficult",
                "Didn't try uploading"
            ]
        },
        {
            "title": "Did you receive confirmation after submitting?",
            "type": "RADIO",
            "required": False,
            "options": ["Yes, clear confirmation", "Unclear if it submitted", "No confirmation", "Couldn't submit"]
        }
    ]
    
    for q in vendor_app_questions:
        requests.append({"createItem": create_question_item(q, index)})
        index += 1
    
    # === VENDOR DASHBOARD ===
    requests.append({
        "createItem": {
            "item": {
                "title": "Part B: Vendor Dashboard",
                "description": "Task: Explore the vendor dashboard features (if accessible)",
                "textItem": {}
            },
            "location": {"index": index}
        }
    })
    index += 1
    
    vendor_dash_questions = [
        {
            "title": "Could you access the vendor dashboard?",
            "type": "RADIO",
            "required": False,
            "options": ["Yes, easily", "Yes, but took some finding", "No", "Didn't try"]
        },
        {
            "title": "What features were available? (Select all that apply)",
            "type": "CHECKBOX",
            "required": False,
            "options": [
                "View application status",
                "Manage menu items",
                "Add/edit products",
                "View orders",
                "Sales analytics",
                "Profile settings",
                "Event assignments",
                "Didn't access dashboard",
                "Other (please specify below)"
            ]
        },
        {
            "title": "If you selected 'Other' above, please specify:",
            "type": "TEXT",
            "required": False
        },
        {
            "title": "Rate the vendor dashboard interface (if accessed)",
            "type": "SCALE",
            "required": False,
            "description": "1 = Very confusing, 5 = Very intuitive",
            "scale": {"low": 1, "high": 5}
        },
        {
            "title": "What worked well in the vendor dashboard? (Select all that apply)",
            "type": "CHECKBOX",
            "required": False,
            "options": [
                "Easy navigation",
                "Clear menu management",
                "Simple product editing",
                "Good analytics display",
                "Intuitive order management",
                "Clear status indicators",
                "Other (please specify below)"
            ]
        },
        {
            "title": "If you selected 'Other' above, please specify:",
            "type": "TEXT",
            "required": False
        },
        {
            "title": "Would you feel confident managing your business through this dashboard?",
            "type": "RADIO",
            "required": False,
            "options": ["Yes, definitely", "Probably", "Maybe", "Probably not", "Definitely not"]
        },
        {
            "title": "What would make the vendor experience better?",
            "type": "PARAGRAPH",
            "required": False
        }
    ]
    
    for q in vendor_dash_questions:
        requests.append({"createItem": create_question_item(q, index)})
        index += 1
    
    # Execute batch update
    batch_update = {"requests": requests}
    service.forms().batchUpdate(formId=form_id, body=batch_update).execute()
    print("✅ Part 3 complete!")
    
    # Return the last index used
    return index


def add_overall_section(service, form_id, start_index):
    """Adds the Overall Experience section."""
    print("\n📝 Adding final section...")
    
    requests = []
    index = start_index
    
    # Section header
    requests.append({
        "createItem": {
            "item": {
                "title": "🎯 OVERALL EXPERIENCE",
                "description": "Final thoughts on your testing experience",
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
            "title": "Was navigation intuitive across the platform?",
            "type": "RADIO",
            "required": True,
            "options": ["Yes, always clear", "Mostly clear", "Sometimes confusing", "Often confusing", "Very confusing"]
        },
        {
            "title": "Did you encounter any bugs or errors?",
            "type": "RADIO",
            "required": True,
            "options": ["No issues", "Minor issues (didn't affect testing)", "Major issues (affected testing)"]
        },
        {
            "title": "If yes, describe the bugs/errors:",
            "type": "PARAGRAPH",
            "required": False,
            "description": "Please be specific about what happened and where"
        },
        {
            "title": "Overall satisfaction (1-10)",
            "type": "SCALE",
            "required": True,
            "description": "1 = Terrible, 10 = Excellent",
            "scale": {"low": 1, "high": 10}
        },
        {
            "title": "Would you recommend this platform to others?",
            "type": "SCALE",
            "required": True,
            "description": "1 = Definitely not, 10 = Definitely yes",
            "scale": {"low": 1, "high": 10}
        },
        {
            "title": "What did you LIKE most about the platform?",
            "type": "PARAGRAPH",
            "required": True
        },
        {
            "title": "What needs the MOST improvement?",
            "type": "PARAGRAPH",
            "required": True
        },
        {
            "title": "Any additional feedback or suggestions?",
            "type": "PARAGRAPH",
            "required": False
        }
    ]
    
    for q in overall_questions:
        requests.append({"createItem": create_question_item(q, index)})
        index += 1
    
    # === APP NAME VOTING ===
    requests.append({
        "createItem": {
            "item": {
                "title": "🎊 BONUS: Help Us Choose Our App Name!",
                "description": "We're considering new names for our platform. Your input matters!",
                "textItem": {}
            },
            "location": {"index": index}
        }
    })
    index += 1
    
    app_name_questions = [
        {
            "title": "Which app name do you like most?",
            "type": "RADIO",
            "required": False,
            "options": [
                "JomEvent",
                "EventGo", 
                "FestiGo",
                "FestiLink",
                "Eventify",
                "Keep current name (City Services Event)",
                "I have a better suggestion (see below)"
            ]
        },
        {
            "title": "If you have a better name suggestion, please share it here:",
            "type": "TEXT",
            "required": False,
            "description": "Feel free to propose your own creative name!"
        },
        {
            "title": "Why do you like your chosen name? (Optional)",
            "type": "PARAGRAPH",
            "required": False,
            "description": "What makes it catchy, memorable, or suitable for an event platform?"
        }
    ]
    
    for q in app_name_questions:
        requests.append({"createItem": create_question_item(q, index)})
        index += 1
    
    # Thank you message
    requests.append({
        "createItem": {
            "item": {
                "title": "Thank You! 🎉",
                "description": (
                    "Your feedback is invaluable!\n\n"
                    "Thank you for taking the time to test City Services Event platform.\n"
                    "Your insights will help us improve the user experience.\n\n"
                    "If you tested only one role and want to test the other,\n"
                    "feel free to submit this form and fill it out again!"
                ),
                "textItem": {}
            },
            "location": {"index": index}
        }
    })
    
    # Execute batch update
    batch_update = {"requests": requests}
    service.forms().batchUpdate(formId=form_id, body=batch_update).execute()
    print("✅ Final section complete!")
    
    # Return the last index used
    return index


if __name__ == '__main__':
    print("="*60)
    print("Google Forms Auto-Generator - FLEXIBLE VERSION")
    print("City Services Event User Testing")
    print("="*60)
    print("\n🚀 Creating flexible testing form...\n")
    
    create_flexible_form()
