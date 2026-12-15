export const DEFAULT_STRUCTURE = {
  "version": 0,
  "sites": [
    "Teleperformance",
    "Octopus",
    "Transcom",
    "Sutherland",
    "Extensya",
    "Mind Bridge",
    "Data Direct",
    "High Performance",
    "Inhouse"
  ],
  "hiddenSites": [],
  "hiddenModules": [],
  "lobs": [
    "Live Chat",
    "Live Chat t-pro",
    "Ticketing",
    "Content NAT",
    "Content NFV",
    "Tier II",
    "PS Chat",
    "PS Calls",
    "Payment Reconciliation",
    "Rider Support",
    "Universal Agent (RS & PS)"
  ],
  "sections": {
    "briefing": [
      {
        "id": "dprDone",
        "label": "Was the daily performance review done?",
        "sub": "Including the team's yesterday's achievement of KPIs and weekly targets",
        "type": "yesno",
        "col": 85
      },
      {
        "id": "dprEfficiency",
        "label": "DPR Efficiency",
        "sub": "Is it detailed and well presented?",
        "type": "rating",
        "col": 86
      },
      {
        "id": "briefObjectives",
        "label": "Sets clear objectives & Agenda",
        "sub": "What \"good\" looks like today",
        "type": "rating",
        "col": 9
      },
      {
        "id": "briefScope",
        "label": "Explains scope + SOP focus",
        "sub": "What to do / what not to do",
        "type": "rating",
        "col": 10
      },
      {
        "id": "briefRisks",
        "label": "Prepares trainees for risks",
        "sub": "Critical errors, escalation triggers",
        "type": "rating",
        "col": 11
      },
      {
        "id": "briefUnderstanding",
        "label": "Confirms understanding",
        "sub": "Quick check questions before starting",
        "type": "rating",
        "col": 12
      },
      {
        "id": "briefActionPlan",
        "label": "Gives a clear action plan",
        "sub": "Steps + tools + where to find info",
        "type": "rating",
        "col": 13
      },
      {
        "id": "briefQuestions",
        "label": "Handles questions confidently without losing flow",
        "type": "rating",
        "col": 79
      },
      {
        "id": "briefYesterday",
        "label": "Covers yesterday's / last week's top failed areas across all KPIs",
        "sub": "Clear strengths + gaps, not generic",
        "type": "rating",
        "col": 80
      },
      {
        "id": "briefImpAreas",
        "label": "Improvement Areas",
        "type": "textarea",
        "col": 26,
        "required": false
      },
      {
        "id": "briefStrengths",
        "label": "Strength Points",
        "type": "textarea",
        "col": 70,
        "required": true
      }
    ],
    "floorSupport": [
      {
        "id": "floorPresence",
        "label": "Visible presence on the floor",
        "sub": "Available, proactive, not only reactive",
        "type": "rating",
        "col": 14
      },
      {
        "id": "floorObservation",
        "label": "Active observation",
        "sub": "Monitors interactions in real time; uses evidence",
        "type": "rating",
        "col": 15
      },
      {
        "id": "floorControl",
        "label": "Floor control",
        "sub": "Keeps trainees focused; manages noise/distractions",
        "type": "rating",
        "col": 16
      },
      {
        "id": "floorPriority",
        "label": "Prioritization",
        "sub": "Supports highest-risk cases first: critical errors/escalations",
        "type": "rating",
        "col": 17
      },
      {
        "id": "floorPace",
        "label": "Maintains pace",
        "sub": "Prevents backlog; supports flow without slowing production",
        "type": "rating",
        "col": 18
      },
      {
        "id": "floorCoaching",
        "label": "Coaching is specific and actionable",
        "sub": "Not generic",
        "type": "rating",
        "col": 19
      },
      {
        "id": "floorErrors",
        "label": "Corrects critical errors immediately",
        "sub": "Prevents repeated mistakes",
        "type": "rating",
        "col": 20
      },
      {
        "id": "floorSop",
        "label": "Uses SOP/KB references",
        "sub": "During coaching (teaches \"where to find it\")",
        "type": "rating",
        "col": 21
      },
      {
        "id": "floorIndependence",
        "label": "Balances support vs independence",
        "sub": "Guides without doing the work for them",
        "type": "rating",
        "col": 22
      },
      {
        "id": "playvoxDoc",
        "label": "Coaching documented on Playvox?",
        "sub": "Followed the correct complete documentation on Playvox",
        "type": "rating",
        "col": 108
      },
      {
        "id": "agentAware",
        "label": "Agent is aware of their performance status",
        "sub": "Targets achievement (improvements & strengths)",
        "type": "yesno",
        "col": 25
      },
      {
        "id": "conductedSbs",
        "label": "Did the trainer conduct a Side-by-Side (SBS) during this session?",
        "sub": "Select Yes to evaluate the SBS using the Side-by-Side (OJT) rubric",
        "type": "yesno",
        "required": true
      },
      {
        "id": "floorImpAreas",
        "label": "Improvement Areas",
        "type": "textarea",
        "col": 72,
        "required": true
      },
      {
        "id": "floorStrengths",
        "label": "Strength Points",
        "type": "textarea",
        "col": 70,
        "required": true
      }
    ],
    "debriefing": [
      {
        "id": "debriefEvidence",
        "label": "Collects evidence",
        "sub": "Uses real examples from the shift: tickets/chats/calls",
        "type": "rating",
        "col": 27
      },
      {
        "id": "debriefFeedback",
        "label": "Gives specific feedback",
        "sub": "Clear strengths + gaps, not generic",
        "type": "rating",
        "col": 28
      },
      {
        "id": "debriefCorrection",
        "label": "Coaches with correction",
        "sub": "Shows the right way + why, links to SOP",
        "type": "rating",
        "col": 29
      },
      {
        "id": "debriefActions",
        "label": "Creates improvement actions",
        "sub": "1-3 measurable actions for next shift",
        "type": "rating",
        "col": 30
      },
      {
        "id": "debriefProgress",
        "label": "Tracks progress",
        "sub": "Follows up on previous gaps and improvement trend",
        "type": "rating",
        "col": 31
      },
      {
        "id": "debriefStrengths",
        "label": "Overall Strengths",
        "type": "textarea",
        "col": 77,
        "required": false
      },
      {
        "id": "debriefImpAreas",
        "label": "Overall Improvement Areas",
        "type": "textarea",
        "col": 26,
        "required": true
      }
    ],
    "knowledgeDelivery": [
      {
        "id": "kdAccuracy",
        "label": "Content accuracy",
        "sub": "No wrong info / correct actions & process",
        "type": "rating",
        "col": 32
      },
      {
        "id": "kdPreparation",
        "label": "Preparation level",
        "sub": "Agenda, materials, examples, time plan",
        "type": "rating",
        "col": 33
      },
      {
        "id": "kdDepth",
        "label": "Content depth vs audience level",
        "sub": "Right level, not too basic/advanced",
        "type": "rating",
        "col": 34
      },
      {
        "id": "kdClarity",
        "label": "Explains concepts clearly and logically",
        "type": "rating",
        "col": 35
      },
      {
        "id": "kdExamples",
        "label": "Uses practical examples and checks understanding",
        "type": "rating",
        "col": 36
      },
      {
        "id": "kdSummary",
        "label": "Summarizes key points and links to Practical Application",
        "type": "rating",
        "col": 37
      },
      {
        "id": "kdParticipation",
        "label": "Manages participation",
        "sub": "Balanced, includes quiet learners",
        "type": "rating",
        "col": 38
      },
      {
        "id": "kdQuestions",
        "label": "Handles questions confidently without losing flow",
        "type": "rating",
        "col": 39
      },
      {
        "id": "kdEngagement",
        "label": "Maintains engagement",
        "sub": "Energy, interaction, activities",
        "type": "rating",
        "col": 40
      },
      {
        "id": "kdMovement",
        "label": "Movement/positioning supports learning",
        "sub": "Doesn't block screen, uses space well",
        "type": "rating",
        "col": 41
      },
      {
        "id": "kdScreen",
        "label": "Uses screen effectively",
        "sub": "Pace, highlighting, visibility",
        "type": "rating",
        "col": 42
      },
      {
        "id": "kdBoard",
        "label": "Uses board/tools effectively",
        "sub": "Clear writing, structured notes, annotations",
        "type": "rating",
        "col": 43
      },
      {
        "id": "kdTone",
        "label": "Tone is professional, confident, and engaging",
        "type": "rating",
        "col": 44
      },
      {
        "id": "kdVoice",
        "label": "Voice clarity and pace",
        "sub": "Not too fast/slow; easy to follow",
        "type": "rating",
        "col": 45
      },
      {
        "id": "kdQuizzes",
        "label": "Uses questions/quizzes effectively to confirm learning",
        "type": "rating",
        "col": 46
      },
      {
        "id": "kdFeedback",
        "label": "Gives clear feedback and corrects misunderstandings",
        "type": "rating",
        "col": 47
      },
      {
        "id": "kdTime",
        "label": "Time management & session discipline",
        "sub": "Includes managing break, session start and end time",
        "type": "rating",
        "col": 48
      },
      {
        "id": "kdBehavior",
        "label": "Professional behavior",
        "sub": "Respectful, consistent, fair",
        "type": "rating",
        "col": 49
      },
      {
        "id": "kdOwnership",
        "label": "Ownership",
        "sub": "Follows up, improves based on feedback",
        "type": "rating",
        "col": 50
      },
      {
        "id": "kdOverallStr",
        "label": "Overall Strength Points",
        "type": "textarea",
        "col": 75,
        "required": true
      },
      {
        "id": "kdOverallImp",
        "label": "Overall Improvement Area",
        "type": "textarea",
        "col": 76,
        "required": true
      }
    ],
    "trainingSession": [
      {
        "id": "tsVocalClarity",
        "label": "Vocal Clarity & Body Language",
        "type": "rating",
        "group": "Facilitation & Delivery",
        "description": "Ensures the training room, system access, and attendance trackers (DPR) are fully prepared before starting."
      },
      {
        "id": "tsEnergy",
        "label": "Energy & Enthusiasm",
        "type": "rating",
        "group": "Facilitation & Delivery",
        "description": "Clearly states the session's agenda, learning objectives, and expected outcomes at the beginning."
      },
      {
        "id": "tsSimplifying",
        "label": "Simplifying Complex Concepts",
        "type": "rating",
        "group": "Facilitation & Delivery",
        "description": "Explains the processes, SOPs, and product knowledge accurately without misleading information."
      },
      {
        "id": "tsAccuracy",
        "label": "Information Accuracy",
        "type": "rating",
        "group": "Content Mastery & Accuracy",
        "description": "Adheres to the training schedule, starting on time, and allocates appropriate time to each topic."
      },
      {
        "id": "tsScenarios",
        "label": "Real-Life Scenarios",
        "type": "rating",
        "group": "Content Mastery & Accuracy",
        "description": "Uses a clear voice, professional tone, and appropriate body language to maintain attention."
      },
      {
        "id": "tsHandlingQuestions",
        "label": "Handling Questions",
        "type": "rating",
        "group": "Content Mastery & Accuracy",
        "description": "Encourages trainee participation, facilitates discussions, and keeps the class actively engaged."
      },
      {
        "id": "tsQuestioning",
        "label": "Interactive Questioning",
        "type": "rating",
        "group": "Audience Engagement & Checks",
        "description": "Listens carefully to questions and provides clear, accurate, and satisfying answers."
      },
      {
        "id": "tsReadingRoom",
        "label": "Reading the Room",
        "type": "rating",
        "group": "Audience Engagement & Checks",
        "description": "Uses frequent checks for understanding (CFU) like direct questions or quick quizzes to confirm comprehension."
      },
      {
        "id": "tsKnowledgeChecks",
        "label": "Knowledge Checks",
        "type": "rating",
        "group": "Audience Engagement & Checks",
        "description": "Facilitates effective role-plays, system practice, or hands-on activities to apply the learned knowledge."
      },
      {
        "id": "tsTimeManagement",
        "label": "Time Management",
        "type": "rating",
        "group": "Classroom & Time Management",
        "description": "Provides immediate, constructive, and actionable feedback during practical activities."
      },
      {
        "id": "tsDisruptions",
        "label": "Handling Disruptions",
        "type": "rating",
        "group": "Classroom & Time Management",
        "description": "Maintains class discipline, manages side-talks effectively, and ensures a professional learning environment."
      },
      {
        "id": "tsTools",
        "label": "Tools Utilization",
        "type": "rating",
        "group": "Classroom & Time Management",
        "description": "Summarizes key takeaways, reviews the objectives, and outlines the next steps before closing the session."
      }
    ],
    "sideBySideOjt": [
      {
        "id": "sbojtGoalSettingBriefing",
        "label": "Goal Setting & Briefing",
        "type": "rating",
        "group": "Pre-Session & Setup"
      },
      {
        "id": "sbojtSystemReadiness",
        "label": "System Readiness",
        "type": "rating",
        "group": "Pre-Session & Setup"
      },
      {
        "id": "sbojtPromotingIndependence",
        "label": "Promoting Independence (Avoiding over-support or spoon-feeding the agent)",
        "type": "rating",
        "group": "Live Observation & Floor Behavior"
      },
      {
        "id": "sbojtAppropriateCallTakeover",
        "label": "Appropriate Call Takeover (Taking over the interaction only when necessary/for demonstration)",
        "type": "rating",
        "group": "Live Observation & Floor Behavior"
      },
      {
        "id": "sbojtSystemGuidance",
        "label": "System Guidance (Empowering the agent without taking control)",
        "type": "rating",
        "group": "Live Observation & Floor Behavior"
      },
      {
        "id": "sbojtPlayvoxDocumentation",
        "label": "Did the trainer document the Side-by-Side (SBS) in Playvox?",
        "type": "yesno",
        "required": true,
        "group": "Playvox Documentation"
      }
    ],
    "demo": [
      {
        "id": "startTime",
        "label": "Start Time",
        "type": "time",
        "col": 73
      },
      {
        "id": "De",
        "label": "Article name",
        "type": "textarea"
      },
      {
        "id": "demoAccuracy",
        "label": "Content accuracy",
        "sub": "No wrong steps/policy",
        "type": "rating",
        "col": 51
      },
      {
        "id": "demoPreparation",
        "label": "Evidence of preparation",
        "sub": "Structure, materials, sequencing",
        "type": "rating",
        "col": 52
      },
      {
        "id": "demoObjective",
        "label": "Clear objective & agenda at the start",
        "type": "rating",
        "col": 53
      },
      {
        "id": "demoExplanation",
        "label": "Clear explanation and logical flow",
        "type": "rating",
        "col": 54
      },
      {
        "id": "demoExamples",
        "label": "Uses examples relevant to work",
        "type": "rating",
        "col": 55
      },
      {
        "id": "demoOpening",
        "label": "Strong opening",
        "type": "rating",
        "col": 56
      },
      {
        "id": "demoIcebreaker",
        "label": "Ice Breaker Efficiency",
        "sub": "The ice breaker is engaging & encourages professional communication",
        "type": "rating",
        "col": 87
      },
      {
        "id": "demoRecap",
        "label": "Strong recap/closing",
        "type": "rating",
        "col": 74
      },
      {
        "id": "demoControl",
        "label": "Controls the session",
        "sub": "Attention, transitions",
        "type": "rating",
        "col": 57
      },
      {
        "id": "demoParticipation",
        "label": "Encourages participation and manages questions",
        "type": "rating",
        "col": 58
      },
      {
        "id": "demoQuestions",
        "label": "Handles unexpected questions calmly and accurately",
        "type": "rating",
        "col": 59
      },
      {
        "id": "demoEngaging",
        "label": "Engaging style",
        "sub": "Interaction, energy",
        "type": "rating",
        "col": 60
      },
      {
        "id": "demoBody",
        "label": "Movement & body language support delivery",
        "type": "rating",
        "col": 61
      },
      {
        "id": "demoScreen",
        "label": "Uses screen effectively",
        "sub": "Visibility, highlighting, pacing",
        "type": "rating",
        "col": 62
      },
      {
        "id": "demoBoard",
        "label": "Uses board/notes effectively",
        "sub": "Clear, structured",
        "type": "rating",
        "col": 63
      },
      {
        "id": "demoVoice",
        "label": "Voice clarity, pace, confidence",
        "type": "rating",
        "col": 64
      },
      {
        "id": "demoStrengthss",
        "label": "Activity relevance to session topic",
        "type": "rating"
      },
      {
        "id": "demoStrengths_copy",
        "label": "Activity: Clear rules & time allocation",
        "type": "rating"
      },
      {
        "id": "demoTone",
        "label": "Professional tone and language simplicity",
        "type": "rating",
        "col": 65
      },
      {
        "id": "demoTime",
        "label": "Time control",
        "sub": "Covers planned content within time",
        "type": "rating",
        "col": 66
      },
      {
        "id": "demoTransitions",
        "label": "Smooth transitions between points/activities",
        "type": "rating",
        "col": 67
      },
      {
        "id": "democheck",
        "label": "Check for understanding",
        "type": "rating"
      },
      {
        "id": "demoImpAreas",
        "label": "Improvement Areas",
        "type": "textarea",
        "col": 68,
        "required": true
      },
      {
        "id": "demoStrengths",
        "label": "Strength Points",
        "type": "textarea",
        "col": 69,
        "required": true
      },
      {
        "id": "demoResult",
        "label": "Final Result",
        "type": "select",
        "options": [
          "Accepted",
          "Re-demo",
          "Rejected"
        ],
        "col": 78
      }
    ],
    "gamification": [
      {
        "id": "gamBriefing",
        "label": "Activity briefing delivered as per module",
        "type": "rating",
        "col": 89
      },
      {
        "id": "gamBriefTime",
        "label": "Briefing meets the allocated time",
        "type": "rating",
        "col": 90
      },
      {
        "id": "gamObjective",
        "label": "Game objective clearly communicated",
        "type": "rating",
        "col": 91
      },
      {
        "id": "gamFacilitated",
        "label": "Trainer actively facilitated during gameplay",
        "type": "rating",
        "col": 92
      },
      {
        "id": "gamEqual",
        "label": "Equal support provided to all trainees",
        "type": "rating",
        "col": 93
      },
      {
        "id": "gamHints",
        "label": "Hints provided without giving direct answers",
        "type": "rating",
        "col": 94
      },
      {
        "id": "gamTimeAnnounced",
        "label": "Allocated gameplay time clearly announced",
        "type": "rating",
        "col": 95
      },
      {
        "id": "gamAdhered",
        "label": "Trainees adhered to allocated gameplay time",
        "type": "rating",
        "col": 96
      },
      {
        "id": "gamReminders",
        "label": "Reminders during gameplay time given to alert trainees with the remaining time",
        "type": "rating",
        "col": 97
      },
      {
        "id": "gamProtocol",
        "label": "Trainer followed protocol when trainees did not finish on time (stopped gameplay time)",
        "type": "rating",
        "col": 98
      },
      {
        "id": "gamDebriefStart",
        "label": "Debrief started immediately after game closure",
        "type": "rating",
        "col": 99
      },
      {
        "id": "gamDebriefStruct",
        "label": "Debrief followed structured module questions",
        "type": "rating",
        "col": 100
      },
      {
        "id": "gamLearning",
        "label": "Learning points linked back to training topic",
        "type": "rating",
        "col": 101
      },
      {
        "id": "gamDebriefTime",
        "label": "Debrief meets the allocated time",
        "type": "rating",
        "col": 102
      },
      {
        "id": "gamSequence",
        "label": "Trainer followed gamified module sequence",
        "type": "rating",
        "col": 103
      },
      {
        "id": "gamNoSkip",
        "label": "No unauthorized skipping/alteration of steps",
        "type": "rating",
        "col": 104
      },
      {
        "id": "gamOverallStr",
        "label": "Overall Strength Points",
        "type": "textarea",
        "col": 106,
        "required": true
      },
      {
        "id": "gamOverallImp",
        "label": "Overall Improvement Areas",
        "type": "textarea",
        "col": 107,
        "required": true
      }
    ],
    "summative": [
      {
        "id": "summativeSupport",
        "label": "What is the support provided level?",
        "type": "select",
        "options": [
          "No support",
          "Only question explaination",
          "Over support"
        ],
        "col": 82
      },
      {
        "id": "summativeQuestions",
        "label": "Trainees Level of questions",
        "type": "select",
        "options": [
          "No questions",
          "Normal",
          "Alarming"
        ],
        "col": 83
      },
      {
        "id": "summativeFeedback",
        "label": "Overall Feedback",
        "type": "textarea",
        "col": 84,
        "required": true
      }
    ],
    "coaching": [
      {
        "id": "coachPreparation",
        "label": "Prepared with data/evidence",
        "sub": "Did the trainer come prepared with specific data - call recordings, QA scorecards, CSAT scores, or documented examples - rather than coaching based on memory or general impressions?",
        "type": "rating",
        "col": 109
      },
      {
        "id": "coachFriendly",
        "label": "Friendly, professional, discussed benefits & impact",
        "sub": "Did the trainer open the coaching in a friendly, professional manner? Did they explain why this coaching matters and how improvement will benefit the agent?",
        "type": "rating",
        "col": 110
      },
      {
        "id": "coachPraise",
        "label": "Looked for the positive and praised",
        "sub": "Did the trainer start with or include genuine positive feedback? Did they acknowledge what the agent is doing well before addressing areas for improvement?",
        "type": "rating",
        "col": 111
      },
      {
        "id": "coachListening",
        "label": "Active listening & paraphrasing agent's concerns",
        "sub": "Did the trainer truly listen to the agent - letting them finish, paraphrasing their concerns ('So what you're saying is...'), and showing they understood the agent's perspective?",
        "type": "rating",
        "col": 112
      },
      {
        "id": "coachVenting",
        "label": "Gave space for venting - made it safe to talk",
        "sub": "Did the trainer create a safe, non-judgmental environment where the agent felt comfortable sharing frustrations, challenges, or concerns openly?",
        "type": "rating",
        "col": 113
      },
      {
        "id": "coachRootCause",
        "label": "Identified root cause & discussed it",
        "sub": "Did the trainer dig deeper to find the real reason behind performance issues - not just the symptom but the root cause?",
        "type": "rating",
        "col": 114
      },
      {
        "id": "coachEducationTool",
        "label": "Used correct educational tool",
        "sub": "Did the trainer choose the right method to address the gap - role play, call review, system walkthrough, SOP reference, shadowing - rather than just telling the agent what to do?",
        "type": "rating",
        "col": 115
      },
      {
        "id": "coachUnderstanding",
        "label": "Ensured understanding",
        "sub": "Did the trainer verify that the agent understood the feedback and the correct approach? Did they ask the agent to explain it back or demonstrate the skill?",
        "type": "rating",
        "col": 116
      },
      {
        "id": "coachSolution",
        "label": "Being part of the solution",
        "sub": "Did the trainer offer concrete help - such as SBS support, offline monitoring, additional resources, or escalation - rather than just pointing out the problem?",
        "type": "rating",
        "col": 117
      },
      {
        "id": "coachSmartTarget",
        "label": "Setting SMART target",
        "sub": "Did the trainer set a Specific, Measurable, Achievable, Relevant, and Time-bound target for the agent? (e.g., 'Increase QA score from 78% to 85% by end of next week')",
        "type": "rating",
        "col": 118
      },
      {
        "id": "coachExpectations",
        "label": "Setting expectations",
        "sub": "Did the trainer clearly communicate what is expected going forward - the standard to meet, the behavior to change, and the consequence of not improving?",
        "type": "rating",
        "col": 119
      },
      {
        "id": "coachFollowup",
        "label": "Follow-up on previous coaching action items",
        "sub": "Did the trainer review action items from the last coaching session? Did they check whether the agent followed through and whether there was improvement?",
        "type": "rating",
        "col": 120
      },
      {
        "id": "coachEngagement",
        "label": "Agent engagement & buy-in",
        "sub": "Was the agent actively involved in the conversation - not just listening passively? Did the trainer check if the agent agrees with the plan and is committed to improving?",
        "type": "rating",
        "col": 121
      },
      {
        "id": "coachOutcome",
        "label": "Duration & outcome of coaching - close & motivate",
        "sub": "Was the coaching an appropriate length? Did the trainer close by summarizing key points, motivating the agent, and ending on a positive note?",
        "type": "rating",
        "col": 122
      },
      {
        "id": "coachOverallStr",
        "label": "Coaching - Strengths",
        "sub": "What did the trainer do well during the coaching session?",
        "type": "textarea",
        "col": 123,
        "required": false
      },
      {
        "id": "coachOverallImp",
        "label": "Coaching - Improvement Areas",
        "sub": "What should the trainer improve in their coaching approach?",
        "type": "textarea",
        "col": 124,
        "required": false
      }
    ]
  },
  "forms": [
    {
      "id": "tof",
      "label": "New Evaluation",
      "collection": "submissions",
      "card": true,
      "order": 0,
      "icon": "rate_review",
      "badge": "Quality"
    },
    {
      "id": "demoRequest",
      "label": "Demo Request",
      "collection": "demoRequests",
      "card": true,
      "order": 1,
      "icon": "event_available",
      "badge": "Scheduling",
      "postSubmit": {
        "email": "demoRequest"
      },
      "defaultStatus": "Pending"
    },
    {
      "id": "material",
      "label": "Material Submission",
      "collection": "materials",
      "card": true,
      "order": 2,
      "icon": "upload_file",
      "badge": "Upload",
      "postSubmit": {
        "email": "material"
      },
      "defaultStatus": "Received"
    },
    {
      "id": "activities",
      "label": "Trainer's Activities",
      "collection": "activities",
      "card": true,
      "order": 3,
      "icon": "assignment",
      "badge": "Activities",
      "postSubmit": {
        "email": "activities"
      },
      "defaultStatus": "Submitted"
    }
  ]
};
