#!/bin/bash

BASE_FILE="/usr/bin/github"

# remove symbolic links in /usr/bin directory, except during an upgrade,
# where this runs after the new package's post script
if [ "$1" -eq 0 ]; then
  rm -f ${BASE_FILE}
fi

exit 0
