"""
Google Forms Auto-Generator for User Testing Feedback
======================================================

This script automatically creates a comprehensive user testing feedback form
using the Google Forms API based on the USER_TESTING_FEEDBACK_FORM_GUIDE.md

Prerequisites:
1. Enable Google Forms API in Google Cloud Console
2. Create OAuth 2.0 credentials
3. Install required packages: pip install google-auth google-auth-oauthlib google-auth-httplib2 google-api-python-client

Usage:
    python create_google_form.py
"""

import os.path
import json
from google.auth.transport.requests import Request
from google.oauth2.credentials import Credentials
from google_auth_oauthlib.flow import InstalledAppFlow
from googleapiclient.discovery import build
from googleapiclient.errors import HttpError

# If modifying these scopes, delete the file token.json.
SCOPES = ['https://www.googleapis.com/auth/forms.body']

def get_credentials():
    """Gets valid user credentials from storage or initiates OAuth flow."""
    creds = None
    # The file token.json stores the user's access and refresh tokens
    if os.path.exists('token.json'):
        creds = Credentials.from_authorized_user_file('token.json', SCOPES)
    
    # If there are no (valid) credentials available, let the user log in
    if not creds or not creds.valid:
        if creds and creds.expired and creds.refresh_token:
            creds.refresh(Request())
        else:
            flow = InstalledAppFlow.from_client_secrets_file(
                'credentials.json', SCOPES)
            creds = flow.run_local_server(port=0)
        
        # Save the credentials for the next run
        with open('token.json', 'w') as token:
            token.write(creds.to_json())
    
    return creds


def create_form_structure():
    """Creates the complete form structure as a dictionary."""
    
    NEW_FORM = {
        "info": {
            "title": "User Testing Feedback - Event Management System",
            "documentTitle": "User Testing Feedback Form"
        }
    }
    
    return NEW_FORM


def create_user_testing_form():
    """Creates the complete user testing feedback form."""
    
    try:
        creds = get_credentials()
        service = build('forms', 'v1', credentials=creds)
        
        # Create a new form
        form_structure = create_form_structure()
        result = service.forms().create(body=form_structure).execute()
        form_id = result['formId']
        
        print(f"✅ Form created successfully!")
        print(f"📋 Form ID: {form_id}")
        print(f"🔗 Edit URL: https://docs.google.com/forms/d/{form_id}/edit")
        print(f"👥 Public URL: https://docs.google.com/forms/d/{form_id}/viewform")
        
        # Now add all the questions in batches
        requests = []
        
        # ==========================================
        # SECTION 1: Introduction & Consent
        # ==========================================
        requests.append({
            "updateFormInfo": {
                "info": {
                    "description": (
                        "Thank you for helping us test the Centralised Event Management System!\n\n"
                        "This testing session will take approximately 30-45 minutes. You'll be guided through different scenarios as if you're a real user of the platform.\n\n"
                        "What we're testing:\n"
                        "✅ Browsing and discovering events\n"
                        "✅ User authentication and profile management\n"
                        "✅ Ticket booking and payment process\n"
                        "✅ Food & Beverage ordering\n"
                        "✅ Vendor application workflow\n"
                        "✅ Overall usability and design\n\n"
                        "What you'll need:\n"
                        "• A desktop or laptop computer (recommended) or mobile device\n"
                        "• Internet connection\n"
                        "• Email address for registration\n"
                        "• About 30-45 minutes of uninterrupted time\n\n"
                        "Important Notes:\n"
                        "• This is a TEST environment - no real payments will be processed\n"
                        "• Your feedback is anonymous and will only be used for improvement\n"
                        "• Feel free to be honest - we want to know what works and what doesn't!"
                    )
                },
                "updateMask": "description"
            }
        })
        
        # Q1: Consent
        requests.append({
            "createItem": {
                "item": {
                    "title": "I consent to participate in this user testing session",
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
                "location": {"index": 0}
            }
        })
        
        # Q2: Testing URL (Description item)
        requests.append({
            "createItem": {
                "item": {
                    "title": "Testing Environment",
                    "description": "Please open this URL in a new tab and keep it open throughout the testing:\n[INSERT YOUR TESTING URL HERE]",
                    "textItem": {}
                },
                "location": {"index": 1}
            }
        })
        
        # ==========================================
        # SECTION 2: User Profile & Experience
        # ==========================================
        requests.append({
            "createItem": {
                "item": {
                    "title": "Section 2: User Profile & Experience",
                    "description": "Let's start by learning a bit about you and your experience with similar platforms.",
                    "pageBreakItem": {}
                },
                "location": {"index": 2}
            }
        })
        
        # Q1: Age group
        requests.append({
            "createItem": {
                "item": {
                    "title": "What is your age group?",
                    "questionItem": {
                        "question": {
                            "required": True,
                            "choiceQuestion": {
                                "type": "RADIO",
                                "options": [
                                    {"value": "18-24"},
                                    {"value": "25-34"},
                                    {"value": "35-44"},
                                    {"value": "45-54"},
                                    {"value": "55+"}
                                ]
                            }
                        }
                    }
                },
                "location": {"index": 3}
            }
        })
        
        # Q2: Technical proficiency
        requests.append({
            "createItem": {
                "item": {
                    "title": "How would you describe your technical proficiency?",
                    "questionItem": {
                        "question": {
                            "required": True,
                            "choiceQuestion": {
                                "type": "RADIO",
                                "options": [
                                    {"value": "Beginner - I'm not very comfortable with technology"},
                                    {"value": "Intermediate - I can navigate most websites and apps"},
                                    {"value": "Advanced - I'm very comfortable with technology"},
                                    {"value": "Expert - I work in tech or have extensive experience"}
                                ]
                            }
                        }
                    }
                },
                "location": {"index": 4}
            }
        })
        
        # Q3: Previous experience
        requests.append({
            "createItem": {
                "item": {
                    "title": "Have you used event management/ticketing platforms before?",
                    "questionItem": {
                        "question": {
                            "required": True,
                            "choiceQuestion": {
                                "type": "RADIO",
                                "options": [
                                    {"value": "Yes, frequently (Eventbrite, Ticketmaster, etc.)"},
                                    {"value": "Yes, occasionally"},
                                    {"value": "Rarely"},
                                    {"value": "Never"}
                                ]
                            }
                        }
                    }
                },
                "location": {"index": 5}
            }
        })
        
        # Q4: Device
        requests.append({
            "createItem": {
                "item": {
                    "title": "What device are you using for this testing?",
                    "questionItem": {
                        "question": {
                            "required": True,
                            "choiceQuestion": {
                                "type": "RADIO",
                                "options": [
                                    {"value": "Desktop/Laptop (Windows)"},
                                    {"value": "Desktop/Laptop (Mac)"},
                                    {"value": "Mobile Phone (iOS)"},
                                    {"value": "Mobile Phone (Android)"},
                                    {"value": "Tablet"}
                                ]
                            }
                        }
                    }
                },
                "location": {"index": 6}
            }
        })
        
        # Q5: Browser
        requests.append({
            "createItem": {
                "item": {
                    "title": "What browser are you using?",
                    "questionItem": {
                        "question": {
                            "required": True,
                            "choiceQuestion": {
                                "type": "RADIO",
                                "options": [
                                    {"value": "Google Chrome"},
                                    {"value": "Mozilla Firefox"},
                                    {"value": "Safari"},
                                    {"value": "Microsoft Edge"},
                                    {"value": "Other"}
                                ],
                                "shuffle": False
                            }
                        }
                    }
                },
                "location": {"index": 7}
            }
        })
        
        # ==========================================
        # SECTION 3: Browse & Explore (Guest User)
        # ==========================================
        requests.append({
            "createItem": {
                "item": {
                    "title": "Scenario 1: Browse & Explore (Guest User)",
                    "description": (
                        "🎯 SCENARIO 1: First-Time Visitor\n\n"
                        "Imagine you've just heard about this event platform from a friend and want to explore what events are available. You haven't created an account yet.\n\n"
                        "TASK: Explore the platform as a guest user and see what events catch your attention.\n\n"
                        "Instructions:\n"
                        "1. Go to the homepage\n"
                        "2. Browse through the available events\n"
                        "3. Click on an event that interests you\n"
                        "4. Explore the event details page\n"
                        "5. Answer the questions below about your experience"
                    ),
                    "pageBreakItem": {}
                },
                "location": {"index": 8}
            }
        })
        
        # Scenario 1 Questions
        requests.extend([
            {
                "createItem": {
                    "item": {
                        "title": "Were you able to easily find the homepage?",
                        "questionItem": {
                            "question": {
                                "required": True,
                                "choiceQuestion": {
                                    "type": "RADIO",
                                    "options": [
                                        {"value": "Yes, very easy"},
                                        {"value": "Yes, but took a moment"},
                                        {"value": "No, it was difficult"},
                                        {"value": "I couldn't find it"}
                                    ]
                                }
                            }
                        }
                    },
                    "location": {"index": 9}
                }
            },
            {
                "createItem": {
                    "item": {
                        "title": "Rate the clarity of the homepage layout",
                        "description": "1 = Very confusing, 5 = Very clear",
                        "questionItem": {
                            "question": {
                                "required": True,
                                "scaleQuestion": {
                                    "low": 1,
                                    "high": 5,
                                    "lowLabel": "Very confusing",
                                    "highLabel": "Very clear"
                                }
                            }
                        }
                    },
                    "location": {"index": 10}
                }
            },
            {
                "createItem": {
                    "item": {
                        "title": "How easy was it to browse through available events?",
                        "questionItem": {
                            "question": {
                                "required": True,
                                "choiceQuestion": {
                                    "type": "RADIO",
                                    "options": [
                                        {"value": "Very easy - I found events immediately"},
                                        {"value": "Easy - Clear but took some exploration"},
                                        {"value": "Neutral - It was okay"},
                                        {"value": "Difficult - Had to search around"},
                                        {"value": "Very difficult - Very confusing"}
                                    ]
                                }
                            }
                        }
                    },
                    "location": {"index": 11}
                }
            },
            {
                "createItem": {
                    "item": {
                        "title": "What information about events was displayed on the main listing?",
                        "description": "Select all that apply",
                        "questionItem": {
                            "question": {
                                "required": False,
                                "choiceQuestion": {
                                    "type": "CHECKBOX",
                                    "options": [
                                        {"value": "Event title"},
                                        {"value": "Event date"},
                                        {"value": "Event location"},
                                        {"value": "Event image/banner"},
                                        {"value": "Price/ticket information"},
                                        {"value": "Event category/type"},
                                        {"value": "Other"}
                                    ]
                                }
                            }
                        }
                    },
                    "location": {"index": 12}
                }
            },
            {
                "createItem": {
                    "item": {
                        "title": "Did you find the event information complete enough to make a decision?",
                        "questionItem": {
                            "question": {
                                "required": True,
                                "choiceQuestion": {
                                    "type": "RADIO",
                                    "options": [
                                        {"value": "Yes, all information I needed was there"},
                                        {"value": "Mostly, but some details were missing"},
                                        {"value": "No, I needed more information"}
                                    ]
                                }
                            }
                        }
                    },
                    "location": {"index": 13}
                }
            },
            {
                "createItem": {
                    "item": {
                        "title": "If information was missing, what information was missing?",
                        "questionItem": {
                            "question": {
                                "required": False,
                                "textQuestion": {
                                    "paragraph": False
                                }
                            }
                        }
                    },
                    "location": {"index": 14}
                }
            },
            {
                "createItem": {
                    "item": {
                        "title": "Rate the visual appeal of the event listings",
                        "description": "1 = Not appealing at all, 5 = Very appealing",
                        "questionItem": {
                            "question": {
                                "required": True,
                                "scaleQuestion": {
                                    "low": 1,
                                    "high": 5,
                                    "lowLabel": "Not appealing",
                                    "highLabel": "Very appealing"
                                }
                            }
                        }
                    },
                    "location": {"index": 15}
                }
            },
            {
                "createItem": {
                    "item": {
                        "title": "When you clicked on an event, did the detail page load properly?",
                        "questionItem": {
                            "question": {
                                "required": True,
                                "choiceQuestion": {
                                    "type": "RADIO",
                                    "options": [
                                        {"value": "Yes, loaded quickly and completely"},
                                        {"value": "Yes, but took a while to load"},
                                        {"value": "Partially - some elements didn't load"},
                                        {"value": "No, page didn't load or showed errors"}
                                    ]
                                }
                            }
                        }
                    },
                    "location": {"index": 16}
                }
            },
            {
                "createItem": {
                    "item": {
                        "title": "What worked well in this browsing experience?",
                        "questionItem": {
                            "question": {
                                "required": True,
                                "textQuestion": {
                                    "paragraph": True
                                }
                            }
                        }
                    },
                    "location": {"index": 17}
                }
            },
            {
                "createItem": {
                    "item": {
                        "title": "What was frustrating or confusing?",
                        "questionItem": {
                            "question": {
                                "required": True,
                                "textQuestion": {
                                    "paragraph": True
                                }
                            }
                        }
                    },
                    "location": {"index": 18}
                }
            },
            {
                "createItem": {
                    "item": {
                        "title": "Any suggestions for improvement?",
                        "questionItem": {
                            "question": {
                                "required": False,
                                "textQuestion": {
                                    "paragraph": True
                                }
                            }
                        }
                    },
                    "location": {"index": 19}
                }
            }
        ])
        
        # Execute batch update for first set
        print("\n📝 Adding questions to form (Part 1/5)...")
        batch_update_1 = {
            "requests": requests
        }
        service.forms().batchUpdate(formId=form_id, body=batch_update_1).execute()
        print("✅ Part 1 complete!")
        
        # Continue with more sections in next batch...
        # Note: Due to API limits, we'll need to make this in multiple batches
        
        # Let's add the remaining sections
        add_authentication_section(service, form_id)
        add_ticket_booking_section(service, form_id)
        add_fnb_section(service, form_id)
        add_vendor_section(service, form_id)
        add_uiux_section(service, form_id)
        add_final_section(service, form_id)
        
        print("\n" + "="*60)
        print("🎉 SUCCESS! Your form has been created!")
        print("="*60)
        print(f"\n📋 Form ID: {form_id}")
        print(f"\n🔗 URLs:")
        print(f"   Edit: https://docs.google.com/forms/d/{form_id}/edit")
        print(f"   View: https://docs.google.com/forms/d/{form_id}/viewform")
        print("\n💡 Next Steps:")
        print("   1. Open the edit URL above")
        print("   2. Update the testing URL in Section 1")
        print("   3. Customize form theme/colors if desired")
        print("   4. Test the form yourself")
        print("   5. Share the view URL with testers")
        print("\n✨ Happy Testing!")
        
        return form_id
        
    except HttpError as error:
        print(f'❌ An error occurred: {error}')
        return None


def add_authentication_section(service, form_id):
    """Adds the User Authentication & Profile section."""
    print("\n📝 Adding questions to form (Part 2/5)...")
    
    requests = []
    
    # Section break
    requests.append({
        "createItem": {
            "item": {
                "title": "Scenario 2: User Authentication & Profile",
                "description": (
                    "🎯 SCENARIO 2: Creating Your Account\n\n"
                    "You've found an interesting event and want to book tickets. To do this, you need to create an account or sign in.\n\n"
                    "TASK: Complete the registration/sign-in process and set up your profile.\n\n"
                    "Instructions:\n"
                    "1. Find and click the Sign In/Register button\n"
                    "2. Choose your preferred sign-in method (Google sign-in recommended for testing)\n"
                    "3. Complete the authentication process\n"
                    "4. Set up or update your user profile\n"
                    "5. Answer the questions below"
                ),
                "pageBreakItem": {}
            },
            "location": {"index": 20}
        }
    })
    
    # Authentication questions
    auth_questions = [
        {
            "title": "How easy was it to find the login/registration option?",
            "type": "RADIO",
            "required": True,
            "options": [
                "Very easy - Immediately visible",
                "Easy - Found it quickly",
                "Neutral - Took a moment",
                "Difficult - Had to search for it",
                "Very difficult - Couldn't find it easily"
            ]
        },
        {
            "title": "Which sign-in method did you use?",
            "type": "RADIO",
            "required": True,
            "options": [
                "Google Sign-In",
                "Email/Password registration",
                "Other"
            ]
        },
        {
            "title": "Rate the ease of the authentication process",
            "type": "SCALE",
            "required": True,
            "description": "1 = Very difficult, 5 = Very easy",
            "scale": {"low": 1, "high": 5}
        },
        {
            "title": "Did you encounter any errors during sign-in/registration?",
            "type": "RADIO",
            "required": True,
            "options": [
                "No, everything worked smoothly",
                "Yes, minor issues that I could resolve",
                "Yes, significant problems"
            ]
        },
        {
            "title": "If yes, please describe the error(s)",
            "type": "TEXT",
            "required": False
        },
        {
            "title": "After signing in, were you able to access your profile/dashboard?",
            "type": "RADIO",
            "required": True,
            "options": [
                "Yes, redirected automatically",
                "Yes, but had to navigate manually",
                "No, couldn't find it",
                "No, encountered errors"
            ]
        },
        {
            "title": "Rate the user profile interface",
            "type": "SCALE",
            "required": True,
            "description": "1 = Very confusing, 5 = Very intuitive",
            "scale": {"low": 1, "high": 5}
        },
        {
            "title": "What profile information could you view/edit?",
            "type": "CHECKBOX",
            "required": False,
            "description": "Select all that apply",
            "options": [
                "Name",
                "Email",
                "Phone number",
                "Profile picture",
                "Address",
                "Preferences",
                "Other"
            ]
        },
        {
            "title": "Did the system remember your login when you refreshed the page?",
            "type": "RADIO",
            "required": True,
            "options": [
                "Yes, stayed logged in",
                "No, had to log in again",
                "Didn't test this"
            ]
        },
        {
            "title": "How secure did the authentication process feel?",
            "type": "RADIO",
            "required": True,
            "options": [
                "Very secure",
                "Somewhat secure",
                "Neutral",
                "Not very secure",
                "Not secure at all"
            ]
        },
        {
            "title": "What would improve the sign-in/registration experience?",
            "type": "PARAGRAPH",
            "required": False
        }
    ]
    
    index = 21
    for q in auth_questions:
        item = create_question_item(q, index)
        requests.append({"createItem": item})
        index += 1
    
    batch_update = {"requests": requests}
    service.forms().batchUpdate(formId=form_id, body=batch_update).execute()
    print("✅ Part 2 complete!")


def add_ticket_booking_section(service, form_id):
    """Adds the Event Discovery & Ticket Booking section."""
    print("\n📝 Adding questions to form (Part 3/5)...")
    
    requests = []
    
    requests.append({
        "createItem": {
            "item": {
                "title": "Scenario 3: Event Discovery & Ticket Booking",
                "description": (
                    "🎯 SCENARIO 3: Booking Your Event Tickets\n\n"
                    "Now that you have an account, it's time to book tickets for an event you're interested in!\n\n"
                    "TASK: Find a paid event, select tickets, and go through the booking process (you won't need to complete actual payment).\n\n"
                    "Instructions:\n"
                    "1. Browse and select a PAID event (one with ticket prices)\n"
                    "2. Click \"Buy Tickets\" or similar button\n"
                    "3. Select ticket type and quantity\n"
                    "4. Proceed through the booking flow\n"
                    "5. Stop at the payment step (don't process actual payment)\n"
                    "6. Answer the questions below"
                ),
                "pageBreakItem": {}
            },
            "location": {"index": 32}
        }
    })
    
    booking_questions = [
        {
            "title": "How easy was it to find a paid event with tickets?",
            "type": "RADIO",
            "required": True,
            "options": ["Very easy", "Easy", "Neutral", "Difficult", "Very difficult"]
        },
        {
            "title": "Were different ticket tiers/categories clearly displayed?",
            "type": "RADIO",
            "required": True,
            "options": [
                "Yes, very clear (e.g., Early Bird, Regular, VIP)",
                "Somewhat clear",
                "Not clear",
                "No different tiers available"
            ]
        },
        {
            "title": "Rate the ease of selecting tickets and quantities",
            "type": "SCALE",
            "required": True,
            "description": "1 = Very difficult, 5 = Very easy",
            "scale": {"low": 1, "high": 5}
        },
        {
            "title": "Did the ticket price and total calculate correctly?",
            "type": "RADIO",
            "required": True,
            "options": [
                "Yes, calculations were accurate",
                "No, there were errors",
                "Didn't notice/check"
            ]
        },
        {
            "title": "Were there any promo code or discount options?",
            "type": "RADIO",
            "required": True,
            "options": [
                "Yes, and I tried using one",
                "Yes, but didn't try",
                "No option available",
                "Didn't notice"
            ]
        },
        {
            "title": "If you have a loyalty points option, was it clear how to use it?",
            "type": "RADIO",
            "required": True,
            "options": [
                "Yes, very clear",
                "Somewhat clear",
                "Not clear",
                "No loyalty points feature visible",
                "Not applicable (didn't have points)"
            ]
        },
        {
            "title": "Rate the overall booking flow",
            "type": "SCALE",
            "required": True,
            "description": "1 = Very confusing, 5 = Very smooth",
            "scale": {"low": 1, "high": 5}
        },
        {
            "title": "At what point in the booking process did you feel most confident?",
            "type": "PARAGRAPH",
            "required": True
        },
        {
            "title": "At what point (if any) did you feel confused or uncertain?",
            "type": "PARAGRAPH",
            "required": True
        },
        {
            "title": "Did you receive clear feedback about your actions (e.g., ticket added, loading states)?",
            "type": "RADIO",
            "required": True,
            "options": [
                "Yes, always knew what was happening",
                "Sometimes, but some actions were unclear",
                "No, often unsure if actions worked"
            ]
        },
        {
            "title": "Would you feel comfortable completing a real purchase with this system?",
            "type": "RADIO",
            "required": True,
            "options": [
                "Yes, definitely",
                "Probably",
                "Maybe",
                "Probably not",
                "Definitely not"
            ]
        },
        {
            "title": "Why or why not would you feel comfortable?",
            "type": "PARAGRAPH",
            "required": True
        },
        {
            "title": "What would make the ticket booking process better?",
            "type": "PARAGRAPH",
            "required": False
        }
    ]
    
    index = 33
    for q in booking_questions:
        item = create_question_item(q, index)
        requests.append({"createItem": item})
        index += 1
    
    batch_update = {"requests": requests}
    service.forms().batchUpdate(formId=form_id, body=batch_update).execute()
    print("✅ Part 3 complete!")


def add_fnb_section(service, form_id):
    """Adds the F&B Ordering Experience section."""
    print("\n📝 Adding questions to form (Part 4/5)...")
    
    requests = []
    
    requests.append({
        "createItem": {
            "item": {
                "title": "Scenario 4: F&B Ordering Experience",
                "description": (
                    "🎯 SCENARIO 4: Pre-ordering Food & Beverages\n\n"
                    "Many events offer pre-order options for food and beverages. Let's test this feature!\n\n"
                    "TASK: Find an event with F&B options, browse the menu, and add items to your cart.\n\n"
                    "Instructions:\n"
                    "1. Navigate to an event that has F&B/food vendors\n"
                    "2. Browse the available food and beverage options\n"
                    "3. Select items and add them to your cart\n"
                    "4. Explore any customization options (variants, add-ons)\n"
                    "5. View your cart\n"
                    "6. Answer the questions below (don't complete payment)"
                ),
                "pageBreakItem": {}
            },
            "location": {"index": 46}
        }
    })
    
    fnb_questions = [
        {
            "title": "Were F&B options clearly visible for events that offer them?",
            "type": "RADIO",
            "required": True,
            "options": [
                "Yes, very prominent",
                "Yes, but not immediately obvious",
                "No, hard to find",
                "Couldn't find any F&B options"
            ]
        },
        {
            "title": "How many different food vendors/options were available?",
            "type": "RADIO",
            "required": True,
            "options": [
                "Multiple vendors with variety",
                "A few vendors",
                "Only one vendor",
                "None visible",
                "Didn't check"
            ]
        },
        {
            "title": "Rate the clarity of the menu presentation",
            "type": "SCALE",
            "required": True,
            "description": "1 = Very confusing, 5 = Very clear",
            "scale": {"low": 1, "high": 5}
        },
        {
            "title": "Were food items displayed with the following information?",
            "type": "CHECKBOX",
            "required": False,
            "description": "Select all that apply",
            "options": [
                "Item name",
                "Description",
                "Price",
                "Images",
                "Dietary information (vegetarian, halal, etc.)",
                "Customization options (size, add-ons)",
                "Availability status"
            ]
        },
        {
            "title": "How easy was it to add items to your cart?",
            "type": "RADIO",
            "required": True,
            "options": [
                "Very easy - One click and done",
                "Easy - Simple process",
                "Neutral - It worked but could be better",
                "Difficult - Took several attempts",
                "Very difficult - Very confusing"
            ]
        },
        {
            "title": "Were you able to customize items (choose variants, add-ons)?",
            "type": "RADIO",
            "required": True,
            "options": [
                "Yes, and it was intuitive",
                "Yes, but it was confusing",
                "No customization options available",
                "Tried but couldn't figure it out"
            ]
        },
        {
            "title": "Could you easily view and modify your cart?",
            "type": "RADIO",
            "required": True,
            "options": [
                "Yes, cart was easily accessible and editable",
                "Yes, but had to search for it",
                "No, cart was not easy to find/modify",
                "Didn't try this"
            ]
        },
        {
            "title": "Did the cart show both event tickets AND F&B items together?",
            "type": "RADIO",
            "required": True,
            "options": [
                "Yes, combined in one cart",
                "No, separate carts",
                "Only had F&B (no tickets)",
                "Didn't check"
            ]
        },
        {
            "title": "Rate the overall F&B ordering experience",
            "type": "SCALE",
            "required": True,
            "description": "1 = Very poor, 5 = Excellent",
            "scale": {"low": 1, "high": 5}
        },
        {
            "title": "What did you like about the F&B ordering feature?",
            "type": "PARAGRAPH",
            "required": True
        },
        {
            "title": "What frustrated you about the F&B ordering?",
            "type": "PARAGRAPH",
            "required": True
        },
        {
            "title": "Suggestions for improving the F&B experience?",
            "type": "PARAGRAPH",
            "required": False
        }
    ]
    
    index = 47
    for q in fnb_questions:
        item = create_question_item(q, index)
        requests.append({"createItem": item})
        index += 1
    
    batch_update = {"requests": requests}
    service.forms().batchUpdate(formId=form_id, body=batch_update).execute()
    print("✅ Part 4 complete!")


def add_vendor_section(service, form_id):
    """Adds the Vendor Application & Dashboard section."""
    print("\n📝 Adding questions to form (Part 5/5)...")
    
    requests = []
    
    requests.append({
        "createItem": {
            "item": {
                "title": "Scenario 5: Vendor Application & Dashboard",
                "description": (
                    "🎯 SCENARIO 5: Becoming a Vendor\n\n"
                    "Now let's switch roles! Imagine you're a food vendor or service provider who wants to sell at events on this platform.\n\n"
                    "TASK: Apply to become a vendor and explore the vendor dashboard (if approved).\n\n"
                    "Instructions:\n"
                    "1. Find the \"Become a Vendor\" or \"Vendor Application\" option\n"
                    "2. Fill out the vendor application form\n"
                    "3. Upload any required documents (you can use placeholder files)\n"
                    "4. Submit the application\n"
                    "5. If you have access to a vendor dashboard, explore it\n"
                    "6. Answer the questions below"
                ),
                "pageBreakItem": {}
            },
            "location": {"index": 59}
        }
    })
    
    vendor_questions = [
        {
            "title": "How easy was it to find the vendor application page?",
            "type": "RADIO",
            "required": True,
            "options": [
                "Very easy - Found it immediately",
                "Easy - Found it quickly",
                "Neutral - Took some looking",
                "Difficult - Had to search extensively",
                "Very difficult - Couldn't find it"
            ]
        },
        {
            "title": "Rate the clarity of the vendor application form",
            "type": "SCALE",
            "required": True,
            "description": "1 = Very confusing, 5 = Very clear",
            "scale": {"low": 1, "high": 5}
        },
        {
            "title": "What information was required in the application?",
            "type": "CHECKBOX",
            "required": False,
            "description": "Select all that apply",
            "options": [
                "Business name",
                "Business type/category",
                "Contact information",
                "Business registration documents",
                "ID verification",
                "Business description",
                "Menu/service details",
                "Bank/payment information",
                "Other"
            ]
        },
        {
            "title": "Were the required fields clearly marked?",
            "type": "RADIO",
            "required": True,
            "options": [
                "Yes, always knew what was required",
                "Mostly, but some confusion",
                "No, unclear what was mandatory"
            ]
        },
        {
            "title": "How was the document upload process?",
            "type": "RADIO",
            "required": True,
            "options": [
                "Easy - uploaded without issues",
                "Worked, but slow or unclear",
                "Difficult - encountered errors",
                "Very difficult - couldn't upload",
                "Didn't try uploading documents"
            ]
        },
        {
            "title": "Did you receive confirmation after submitting the application?",
            "type": "RADIO",
            "required": True,
            "options": [
                "Yes, clear confirmation message",
                "Somewhat - unclear if it submitted",
                "No confirmation received",
                "Application didn't submit"
            ]
        },
        {
            "title": "Were you able to access a vendor dashboard?",
            "type": "RADIO",
            "required": True,
            "options": [
                "Yes, accessed immediately after application",
                "Yes, but had to wait/refresh",
                "No, couldn't access",
                "Didn't try to access"
            ]
        },
        {
            "title": "If you accessed the vendor dashboard, what features were available?",
            "type": "CHECKBOX",
            "required": False,
            "description": "Select all that apply",
            "options": [
                "View application status",
                "Manage menu items",
                "Add/edit products",
                "View orders",
                "Sales analytics",
                "Profile settings",
                "Event assignments",
                "Didn't access dashboard",
                "Other"
            ]
        },
        {
            "title": "Rate the vendor dashboard interface (if accessed)",
            "type": "SCALE",
            "required": False,
            "description": "1 = Very confusing, 5 = Very intuitive",
            "scale": {"low": 1, "high": 5}
        },
        {
            "title": "How clear was the process of adding/editing menu items (if available)?",
            "type": "RADIO",
            "required": True,
            "options": [
                "Very clear and easy",
                "Clear enough",
                "Somewhat confusing",
                "Very confusing",
                "Couldn't find this feature",
                "Didn't try this"
            ]
        },
        {
            "title": "Would you feel confident managing your business through this vendor dashboard?",
            "type": "RADIO",
            "required": True,
            "options": [
                "Yes, definitely",
                "Probably",
                "Maybe",
                "Probably not",
                "Definitely not"
            ]
        },
        {
            "title": "What would make the vendor application/dashboard better?",
            "type": "PARAGRAPH",
            "required": False
        }
    ]
    
    index = 60
    for q in vendor_questions:
        item = create_question_item(q, index)
        requests.append({"createItem": item})
        index += 1
    
    batch_update = {"requests": requests}
    service.forms().batchUpdate(formId=form_id, body=batch_update).execute()
    print("✅ Part 5 complete!")


def add_uiux_section(service, form_id):
    """Adds the UI/UX & Accessibility section."""
    print("\n📝 Adding UI/UX section...")
    
    requests = []
    
    requests.append({
        "createItem": {
            "item": {
                "title": "UI/UX & Accessibility Feedback",
                "description": (
                    "🎯 GENERAL EXPERIENCE: Design, Usability & Accessibility\n\n"
                    "Let's evaluate the overall design, usability, and accessibility of the platform across all the scenarios you've tested."
                ),
                "pageBreakItem": {}
            },
            "location": {"index": 72}
        }
    })
    
    uiux_questions = [
        {
            "title": "Rate the overall visual design of the platform",
            "type": "SCALE",
            "required": True,
            "description": "1 = Very poor, 5 = Excellent",
            "scale": {"low": 1, "high": 5}
        },
        {
            "title": "The color scheme is:",
            "type": "RADIO",
            "required": True,
            "options": [
                "Very appealing",
                "Appealing",
                "Neutral",
                "Unappealing",
                "Very unappealing"
            ]
        },
        {
            "title": "The typography (fonts and text sizes) is:",
            "type": "RADIO",
            "required": True,
            "options": [
                "Very easy to read",
                "Easy to read",
                "Neutral",
                "Difficult to read",
                "Very difficult to read"
            ]
        },
        {
            "title": "Images and graphics loaded:",
            "type": "RADIO",
            "required": True,
            "options": [
                "Quickly and clearly",
                "Slowly but completely",
                "With some errors or missing images",
                "Very slowly or mostly failed to load"
            ]
        },
        {
            "title": "Did the website layout adjust properly to your screen size?",
            "type": "RADIO",
            "required": True,
            "options": [
                "Yes, perfect layout",
                "Yes, mostly good",
                "Somewhat - some elements were off",
                "No, layout was broken",
                "Not applicable (desktop only)"
            ]
        },
        {
            "title": "Rate the overall performance/speed of the platform",
            "type": "SCALE",
            "required": True,
            "description": "1 = Very slow, 5 = Very fast",
            "scale": {"low": 1, "high": 5}
        },
        {
            "title": "Did you experience any of these issues?",
            "type": "CHECKBOX",
            "required": False,
            "description": "Select all that apply",
            "options": [
                "Pages taking too long to load",
                "Buttons not responding immediately",
                "Images loading slowly",
                "Forms lagging when typing",
                "Page freezing or crashing",
                "None - everything was smooth"
            ]
        },
        {
            "title": "Rate the ease of navigation throughout the platform",
            "type": "SCALE",
            "required": True,
            "description": "1 = Very difficult, 5 = Very easy",
            "scale": {"low": 1, "high": 5}
        },
        {
            "title": "Were you always aware of where you were in the platform?",
            "type": "RADIO",
            "required": True,
            "options": [
                "Yes, always clear",
                "Mostly clear",
                "Sometimes confused",
                "Often confused",
                "Always confused"
            ]
        },
        {
            "title": "Did you know how to go back or return to previous pages?",
            "type": "RADIO",
            "required": True,
            "options": [
                "Yes, always obvious",
                "Usually obvious",
                "Sometimes unclear",
                "Often unclear",
                "Never clear"
            ]
        },
        {
            "title": "Were error messages (if any) helpful?",
            "type": "RADIO",
            "required": True,
            "options": [
                "Yes, told me exactly what to do",
                "Somewhat helpful",
                "Not helpful",
                "No error messages appeared",
                "Didn't encounter any errors"
            ]
        },
        {
            "title": "Did you try keyboard navigation (Tab key)?",
            "type": "RADIO",
            "required": True,
            "options": [
                "Yes, and it worked well",
                "Yes, but it was problematic",
                "No, didn't try"
            ]
        },
        {
            "title": "If keyboard navigation was problematic, what issues did you find?",
            "type": "PARAGRAPH",
            "required": False
        },
        {
            "title": "Were interactive elements (buttons, links) easy to identify and click?",
            "type": "RADIO",
            "required": True,
            "options": [
                "Yes, very clear and large enough",
                "Mostly clear",
                "Somewhat unclear",
                "Difficult to identify or too small"
            ]
        },
        {
            "title": "Did you notice any accessibility features?",
            "type": "CHECKBOX",
            "required": False,
            "description": "Select all that apply",
            "options": [
                "Good color contrast",
                "Clear focus indicators",
                "Alt text for images",
                "Keyboard shortcuts",
                "Screen reader friendly",
                "Not sure / Didn't notice"
            ]
        },
        {
            "title": "If you tested on mobile, rate the mobile experience",
            "type": "SCALE",
            "required": False,
            "description": "1 = Very poor, 5 = Excellent",
            "scale": {"low": 1, "high": 5}
        },
        {
            "title": "Mobile-specific issues encountered (if applicable)",
            "type": "PARAGRAPH",
            "required": False
        }
    ]
    
    index = 73
    for q in uiux_questions:
        item = create_question_item(q, index)
        requests.append({"createItem": item})
        index += 1
    
    batch_update = {"requests": requests}
    service.forms().batchUpdate(formId=form_id, body=batch_update).execute()
    print("✅ UI/UX section complete!")


def add_final_section(service, form_id):
    """Adds the Overall Experience & Final Thoughts section."""
    print("\n📝 Adding final section...")
    
    requests = []
    
    requests.append({
        "createItem": {
            "item": {
                "title": "Overall Experience & Final Thoughts",
                "description": (
                    "🎯 WRAP-UP: Your Overall Impression\n\n"
                    "Thank you for completing all the testing scenarios! Let's gather your overall thoughts and final feedback."
                ),
                "pageBreakItem": {}
            },
            "location": {"index": 90}
        }
    })
    
    final_questions = [
        {
            "title": "Overall, how would you rate your experience with this platform?",
            "type": "SCALE",
            "required": True,
            "description": "1 = Terrible, 10 = Excellent",
            "scale": {"low": 1, "high": 10}
        },
        {
            "title": "How likely are you to recommend this platform to a friend?",
            "type": "SCALE",
            "required": True,
            "description": "1 = Not at all likely, 10 = Extremely likely",
            "scale": {"low": 1, "high": 10}
        },
        {
            "title": "What was the BEST part of your experience?",
            "type": "PARAGRAPH",
            "required": True
        },
        {
            "title": "What was the WORST part of your experience?",
            "type": "PARAGRAPH",
            "required": True
        },
        {
            "title": "If you could change ONE thing about this platform, what would it be?",
            "type": "PARAGRAPH",
            "required": True
        },
        {
            "title": "Did you encounter any bugs or technical issues?",
            "type": "RADIO",
            "required": True,
            "options": [
                "Yes, several major issues",
                "Yes, a few minor issues",
                "No, everything worked fine"
            ]
        },
        {
            "title": "If yes, please describe the bugs/issues",
            "type": "PARAGRAPH",
            "required": False
        },
        {
            "title": "Compared to other event/ticketing platforms you've used, this platform is:",
            "type": "RADIO",
            "required": True,
            "options": [
                "Much better",
                "Somewhat better",
                "About the same",
                "Somewhat worse",
                "Much worse",
                "Haven't used other platforms"
            ]
        },
        {
            "title": "What features would you like to see added?",
            "type": "PARAGRAPH",
            "required": False
        },
        {
            "title": "On a scale of 1-5, how complete/ready for launch does this platform feel?",
            "type": "RADIO",
            "required": True,
            "options": [
                "1 - Not ready at all, needs major work",
                "2 - Needs significant improvements",
                "3 - Decent, but needs refinements",
                "4 - Nearly ready, minor polish needed",
                "5 - Ready to launch!"
            ]
        },
        {
            "title": "Any additional comments, suggestions, or feedback?",
            "type": "PARAGRAPH",
            "required": False
        }
    ]
    
    index = 91
    for q in final_questions:
        item = create_question_item(q, index)
        requests.append({"createItem": item})
        index += 1
    
    batch_update = {"requests": requests}
    service.forms().batchUpdate(formId=form_id, body=batch_update).execute()
    print("✅ Final section complete!")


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
    
    # Add description if present
    if "description" in question_data:
        item["item"]["description"] = question_data["description"]
    
    # Add appropriate question type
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
    elif question_data["type"] == "TEXT":
        item["item"]["questionItem"]["question"]["textQuestion"] = {
            "paragraph": False
        }
    elif question_data["type"] == "PARAGRAPH":
        item["item"]["questionItem"]["question"]["textQuestion"] = {
            "paragraph": True
        }
    
    return item


if __name__ == '__main__':
    print("="*60)
    print("Google Forms Auto-Generator")
    print("User Testing Feedback Form Creator")
    print("="*60)
    print("\n🚀 Starting form creation process...\n")
    
    create_user_testing_form()
